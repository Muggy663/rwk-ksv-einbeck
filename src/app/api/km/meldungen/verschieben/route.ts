import { NextRequest, NextResponse } from 'next/server';
import { logError, logInfo, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { requireKMOrga } from '@/lib/auth/api-auth';
import { bildeMeldungDokumentId } from '@/lib/km/meldung-id';
import { istDisziplinFuerTyp, type KMSaisonTyp } from '@/lib/utils/km-disziplin-filter';
import { ermittleEinzelklasse, type KmAltersklasse } from '@/lib/utils/altersklassen';

const getKMMeldungenCollection = (jahr: number, disziplinKuerzel: string) => {
  const kuerzel = disziplinKuerzel.toLowerCase();
  // Mapping für die drei verfügbaren Collections
  if (kuerzel === 'kk' || kuerzel === 'kleinkaliber') return `km_meldungen_${jahr}_kk`;
  if (kuerzel === 'kkp' || kuerzel === 'kleinkaliberpistole') return `km_meldungen_${jahr}_kkp`;
  if (kuerzel === 'ld' || kuerzel === 'luftdruck') return `km_meldungen_${jahr}_ld`;
  return `km_meldungen_${jahr}_${kuerzel}`;
};

export async function POST(request: NextRequest) {
  try {
    const auth = await requireKMOrga(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { meldungIds, vonSaison, nachSaison } = await request.json();
    
    if (!meldungIds || !Array.isArray(meldungIds) || !vonSaison || !nachSaison) {
      return NextResponse.json({
        success: false,
        error: 'Fehlende Parameter'
      }, { status: 400 });
    }

    // Hole Saison-Daten für Ziel-Collection
    const nachSaisonDoc = await adminDb.collection('km_saisons').doc(nachSaison).get();
    if (!nachSaisonDoc.exists) {
      return NextResponse.json({
        success: false,
        error: 'Ziel-Saison nicht gefunden'
      }, { status: 400 });
    }

    const nachSaisonData = nachSaisonDoc.data() as any;
    const zielJahr = nachSaisonData.jahr;
    const zielTyp = String(nachSaisonData.disziplinTyp || '').toUpperCase() as KMSaisonTyp;
    if (!zielJahr || !['KK', 'LD', 'KKP'].includes(zielTyp)) {
      return NextResponse.json({ success: false, error: 'Ziel-Saison ohne Jahr oder Disziplin-Typ' }, { status: 422 });
    }
    const zielCollection = getKMMeldungenCollection(zielJahr, zielTyp);

    const vonSaisonDoc = await adminDb.collection('km_saisons').doc(vonSaison).get();
    if (!vonSaisonDoc.exists) {
      return NextResponse.json({ success: false, error: 'Quell-Saison nicht gefunden' }, { status: 400 });
    }
    const vonSaisonData = vonSaisonDoc.data() as any;
    const quellTyp = String(vonSaisonData.disziplinTyp || '').toUpperCase();
    if (!vonSaisonData.jahr || !quellTyp) {
      return NextResponse.json({ success: false, error: 'Quell-Saison ohne Jahr oder Disziplin-Typ' }, { status: 422 });
    }
    const quellCollection = getKMMeldungenCollection(vonSaisonData.jahr, quellTyp);

    // Stammdaten für die Neuberechnung der Altersklasse im Ziel
    const [altersklassenSnap, disziplinenSnap] = await Promise.all([
      adminDb.collection('km_altersklassen').get(),
      adminDb.collection('km_disziplinen').get()
    ]);
    const altersklassenListe = altersklassenSnap.docs.map(d => d.data()) as KmAltersklasse[];
    const disziplinenById = new Map(disziplinenSnap.docs.map(d => [d.id, d.data() as any]));

    let verschobenCount = 0;
    const fehler: { meldungId: string; grund: string }[] = [];

    for (const meldungId of meldungIds) {
      try {
        const alteMeldungRef = adminDb.collection(quellCollection).doc(String(meldungId));
        const alteMeldungDoc = await alteMeldungRef.get();
        if (!alteMeldungDoc.exists) {
          fehler.push({ meldungId, grund: 'Meldung in der Quell-Saison nicht gefunden' });
          continue;
        }
        const meldungData = alteMeldungDoc.data() as any;

        // Disziplin muss zum Typ der Ziel-Saison passen
        const disziplin = disziplinenById.get(meldungData.disziplinId);
        if (!disziplin) {
          fehler.push({ meldungId, grund: 'Disziplin nicht gefunden' });
          continue;
        }
        if (!istDisziplinFuerTyp(disziplin.spoNummer, zielTyp)) {
          fehler.push({ meldungId, grund: `Disziplin ${disziplin.spoNummer || ''} passt nicht zur Ziel-Saison (${zielTyp})` });
          continue;
        }

        // Altersklasse im Ziel-Saisonjahr neu berechnen
        const schuetzeDoc = await adminDb.collection('shooters').doc(String(meldungData.schuetzeId)).get();
        if (!schuetzeDoc.exists) {
          fehler.push({ meldungId, grund: 'Schütze nicht gefunden' });
          continue;
        }
        const schuetze = schuetzeDoc.data() as any;
        const altersklasse = ermittleEinzelklasse({
          birthYear: schuetze.birthYear,
          gender: schuetze.gender,
          auflage: !!disziplin.auflage,
          spoNummer: disziplin.spoNummer,
          saisonJahr: zielJahr,
          altersklassen: altersklassenListe,
          altersgenehmigung: !!schuetze.sondergenehmigung
        });
        if (!altersklasse) {
          fehler.push({ meldungId, grund: 'Altersklasse im Ziel nicht ermittelbar (Geburtsjahr/Geschlecht fehlt oder nicht startberechtigt)' });
          continue;
        }

        // Duplikat im Ziel (auch Alt-Meldungen mit zufälliger ID)
        const duplikate = await adminDb.collection(zielCollection)
          .where('schuetzeId', '==', meldungData.schuetzeId)
          .where('disziplinId', '==', meldungData.disziplinId)
          .limit(1)
          .get();
        if (!duplikate.empty) {
          fehler.push({ meldungId, grund: 'Im Ziel bereits gemeldet' });
          continue;
        }

        // SICHERHEIT: Erst im Ziel anlegen (create schlägt bei vorhandenem Dokument fehl), dann Quelle löschen
        const neueMeldungRef = adminDb.collection(zielCollection)
          .doc(bildeMeldungDokumentId(meldungData.schuetzeId, meldungData.disziplinId, nachSaison));
        // Anlegen und Löschen in EINEM Batch: entweder beides oder nichts (keine doppelte Meldung)
        const batch = adminDb.batch();
        batch.create(neueMeldungRef, {
          ...meldungData,
          saisonId: nachSaison,
          saison: String(zielJahr),
          jahr: zielJahr,
          altersklasse,
          verschobenAm: new Date(),
          verschobenVon: vonSaison,
          urspruenglicheMeldungId: meldungId
        });
        batch.delete(alteMeldungRef);
        await batch.commit();
        verschobenCount++;
      } catch (error) {
        logError(`Fehler beim Verschieben der Meldung ${meldungId}:`, error);
        fehler.push({ meldungId, grund: getErrorMessage(error) });
      }
    }

    logInfo(`${verschobenCount} Meldungen von ${vonSaison} nach ${nachSaison} verschoben, ${fehler.length} Fehler`);

    return NextResponse.json({
      success: fehler.length === 0,
      verschoben: verschobenCount,
      fehler,
      message: fehler.length === 0
        ? `${verschobenCount} Meldungen erfolgreich verschoben`
        : `${verschobenCount} verschoben, ${fehler.length} nicht verschoben`
    });
  } catch (error) {
    logError('Fehler beim Verschieben der Meldungen:', error);
    return NextResponse.json({
      success: false,
      error: getErrorMessage(error)
    }, { status: 500 });
  }
}