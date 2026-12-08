// src/app/api/km/meldungen/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { logError, logWarn, logInfo, logDebug, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { sendKMMeldungNotificationEmail } from '@/lib/services/email-notification-service';
import { requireKMAuth, requireKMSchreibzugriff } from '@/lib/auth/api-auth';
import { pruefeMeldungsZugriff } from '@/lib/km/meldung-rechte';
import { bildeMeldungDokumentId } from '@/lib/km/meldung-id';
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
    // Authentifizierung erforderlich: nur Sportleiter und KM-Orga/Admin dürfen melden.
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const gemeldeteVon = auth.email || 'Vereinsvertreter';

    const body = await request.json();
    const { schuetzeId, disziplinId, saisonId, lmTeilnahme, anmerkung, vmErgebnis } = body;

    if (!schuetzeId || !disziplinId || !saisonId) {
      return NextResponse.json({
        success: false,
        error: 'Schütze, Disziplin und Saison sind erforderlich'
      }, { status: 400 });
    }

    // Hole Saison-Daten
    const saisonDoc = await adminDb.collection('km_saisons').doc(saisonId).get();
    if (!saisonDoc.exists) {
      return NextResponse.json({
        success: false,
        error: 'Saison nicht gefunden'
      }, { status: 400 });
    }

    const saisonData = saisonDoc.data() as any;
    const aktivesJahr = saisonData.jahr;
    const disziplinTyp = saisonData.disziplinTyp; // 'KK' oder 'LD'

    // Verwende Disziplin-Typ aus Saison
    const disziplinKuerzel = disziplinTyp.toLowerCase();

    // Berechtigung serverseitig durchsetzen (bisher nur im Browser): Schütze gehört zum
    // eigenen Verein, Saison aktiv mit offenem Meldeschluss, Disziplin passt zur Saison.
    // Admin und KM-Orga sind ausgenommen.
    if (!auth.isOrga) {
      const [schuetzeCheck, disziplinCheck] = await Promise.all([
        adminDb.collection('shooters').doc(schuetzeId).get(),
        adminDb.collection('km_disziplinen').doc(disziplinId).get(),
      ]);
      const zugriff = pruefeMeldungsZugriff({
        nutzer: { isOrga: auth.isOrga, clubIds: auth.clubIds },
        schuetze: schuetzeCheck.exists ? schuetzeCheck.data() : null,
        saison: saisonData,
        disziplin: disziplinCheck.exists ? (disziplinCheck.data() as { spoNummer?: string }) : null,
      });
      if (!zugriff.ok) {
        return NextResponse.json({ success: false, error: zugriff.error }, { status: zugriff.status });
      }
    }
    // DUPLIKATSPRÜFUNG: Prüfe ob Schütze bereits für diese Disziplin gemeldet ist
    const collectionName = getKMMeldungenCollection(aktivesJahr, disziplinKuerzel);
    const existingMeldungen = await adminDb.collection(collectionName)
      .where('schuetzeId', '==', schuetzeId)
      .where('disziplinId', '==', disziplinId)
      .get();
    
    if (!existingMeldungen.empty) {
      logWarn(`DUPLIKAT ERKANNT: Schütze ${schuetzeId} bereits für Disziplin ${disziplinId} in ${collectionName} gemeldet`);
      return NextResponse.json({
        success: false,
        error: 'Schütze ist bereits für diese Disziplin gemeldet',
        duplicate: true
      }, { status: 409 });
    }

    // Altersklasse (Einzel-Wettkampfklasse) bereits bei der Meldung fixieren,
    // damit sie überall konsistent ist und nicht auf jeder Folgeseite neu
    // (und abweichend) berechnet wird. Datengetrieben aus km_altersklassen.
    let altersklasse: string | null = null;
    try {
      const [schuetzeSnap, disziplinSnap, altersklassenSnap] = await Promise.all([
        adminDb.collection('shooters').doc(schuetzeId).get(),
        adminDb.collection('km_disziplinen').doc(disziplinId).get(),
        adminDb.collection('km_altersklassen').get()
      ]);
      const schuetzeData = schuetzeSnap.exists ? schuetzeSnap.data() : null;
      const disziplinData = disziplinSnap.exists ? disziplinSnap.data() : null;
      const altersklassenListe = altersklassenSnap.docs.map(d => d.data()) as KmAltersklasse[];

      if (schuetzeData && disziplinData) {
        altersklasse = ermittleEinzelklasse({
          birthYear: schuetzeData.birthYear,
          gender: schuetzeData.gender,
          auflage: !!disziplinData.auflage,
          spoNummer: disziplinData.spoNummer,
          saisonJahr: aktivesJahr,
          altersklassen: altersklassenListe,
          altersgenehmigung: !!schuetzeData.sondergenehmigung
        });
      }
    } catch (e) {
      logWarn('Altersklasse konnte bei Meldung nicht berechnet werden:', getErrorMessage(e));
      return NextResponse.json({
        success: false,
        error: 'Altersklasse konnte nicht ermittelt werden (Stammdaten nicht ladbar). Bitte erneut versuchen.'
      }, { status: 500 });
    }
    if (!altersklasse) {
      return NextResponse.json({
        success: false,
        error: 'Altersklasse nicht ermittelbar: Geschlecht oder Geburtsjahr des Schützen fehlt oder der Schütze ist in dieser Disziplin nicht startberechtigt.'
      }, { status: 422 });
    }

    // Echte Firestore-Speicherung
    const meldung = {
      schuetzeId,
      disziplinId,
      saisonId,
      lmTeilnahme: !!lmTeilnahme,
      anmerkung: anmerkung || '',
      altersklasse: altersklasse || null,
      saison: aktivesJahr.toString(),
      jahr: aktivesJahr,
      meldedatum: new Date(),
      status: 'gemeldet',
      gemeldeteVon,
      vmErgebnis: vmErgebnis || null
    };

    // Deterministische ID + create(): parallele POSTs können nicht doppelt anlegen.
    const docRef = adminDb
      .collection(getKMMeldungenCollection(aktivesJahr, disziplinKuerzel))
      .doc(bildeMeldungDokumentId(schuetzeId, disziplinId, saisonId));
    try {
      await docRef.create({
        ...meldung,
        meldedatum: FieldValue.serverTimestamp()
      });
    } catch (createError: any) {
      if (createError?.code === 6 || /already exists|ALREADY_EXISTS/i.test(String(createError?.message))) {
        return NextResponse.json({
          success: false,
          error: 'Schütze ist bereits für diese Disziplin gemeldet',
          duplicate: true
        }, { status: 409 });
      }
      throw createError;
    }

    // E-Mail-Benachrichtigung senden
    try {
      // Hole Schützen-Daten für die E-Mail
      const schuetzeDoc = await adminDb.collection('shooters').doc(schuetzeId).get();
      const schuetzeName = schuetzeDoc.exists ? schuetzeDoc.data()?.name || 'Unbekannt' : 'Unbekannt';
      
      // Hole Disziplin-Daten
      const disziplinDoc = await adminDb.collection('km_disziplinen').doc(disziplinId).get();
      const disziplinName = disziplinDoc.exists ? disziplinDoc.data()?.name || 'Unbekannt' : 'Unbekannt';
      
      await sendKMMeldungNotificationEmail({
        schuetzeName,
        disziplinName,
        lmTeilnahme: !!lmTeilnahme,
        anmerkung: anmerkung || '',
        vmErgebnis: vmErgebnis || null,
        gemeldeteVon,
        jahr: aktivesJahr,
        timestamp: new Date()
      });
      
      logInfo(`KM-Meldung E-Mail gesendet: ${schuetzeName} - ${disziplinName}`);
    } catch (emailError) {
      logError('Fehler beim Senden der KM-Meldung E-Mail:', emailError);
      // E-Mail-Fehler nicht an Client weiterleiten - Meldung ist trotzdem gespeichert
    }

    return NextResponse.json({
      success: true,
      data: { id: docRef.id, ...meldung },
      message: 'Meldung erfolgreich erstellt'
    });

  } catch (error) {
    logError('Fehler beim Erstellen der Meldung:', error);
    logError('Error details:', {
      message: getErrorMessage(error),
      code: getErrorMessage(error),
      stack: getErrorMessage(error)
    });
    return NextResponse.json({
      success: false,
      error: `Fehler: ${getErrorMessage(error)}`,
      details: getErrorMessage(error) || 'unknown',
      fullError: getErrorMessage(error)
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireKMAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const { searchParams } = new URL(request.url);
    const jahr = parseInt(searchParams.get('jahr') || String(new Date().getFullYear()));
    const saisonId = searchParams.get('saison');
    const clubId = searchParams.get('clubId');
    
    // Wenn saisonId angegeben, filtere nach Saison
    if (saisonId) {
      const saisonDoc = await adminDb.collection('km_saisons').doc(saisonId).get();
      if (!saisonDoc.exists) {
        return NextResponse.json({ success: false, data: [], error: 'Saison nicht gefunden' }, { status: 404 });
      }
      
      const saisonData = saisonDoc.data() as any;
      const disziplinTyp = saisonData.disziplinTyp || 'KK';
      const saisonJahr = saisonData.jahr;
      if (!saisonJahr) {
        return NextResponse.json({ success: false, data: [], error: 'Saison ohne Jahr' }, { status: 422 });
      }
      
      // Spezielle Collection-Namen für 2026
      let collectionName;
      if (saisonData.name?.includes('Luftdruckgewehr') || saisonData.name?.includes('Luftdruck')) {
        collectionName = `km_meldungen_${saisonJahr}_ld`;
      } else if (saisonData.name?.includes('Kleinkaliber Pistole')) {
        collectionName = `km_meldungen_${saisonJahr}_kkp`;
      } else if (saisonData.name?.includes('Kleinkaliber')) {
        collectionName = `km_meldungen_${saisonJahr}_kk`;
      } else {
        collectionName = getKMMeldungenCollection(saisonJahr, disziplinTyp.toLowerCase());
      }
      
      logDebug('🔍 Saison-Daten:', { saisonId, saisonData: saisonData.name, collectionName });
      
      const snapshot = await adminDb.collection(collectionName).get();
      
      logDebug('🔍 Collection-Ergebnis:', { collectionName, anzahl: snapshot.docs.length });
      
      let meldungen = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        _collection: disziplinTyp.toLowerCase()
      })) as Array<{ id: string; [key: string]: any }>;
      
      if (clubId) {
        const shootersSnapshot = await adminDb.collection('shooters').where('clubId', '==', clubId).get();
        const clubShooterIds = shootersSnapshot.docs.map(doc => doc.id);
        meldungen = meldungen.filter(meldung => clubShooterIds.includes(meldung.schuetzeId));
      }
      
      return NextResponse.json({
        success: true,
        data: meldungen
      });
    }
    
    // Fallback: Alle Disziplinen für ein Jahr laden
    const collections = ['kk', 'kkp', 'ld'];
    let alleMeldungen: Array<{ id: string; [key: string]: any }> = [];
    
    logDebug('DEBUG: Suche in Jahr:', jahr);
    
    for (const disziplin of collections) {
      try {
        const collectionName = getKMMeldungenCollection(jahr, disziplin);
        logDebug('DEBUG: Lade Collection:', collectionName);
        
        const snapshot = await adminDb.collection(collectionName).get();
        
        logDebug(`DEBUG: Collection ${collectionName} hat ${snapshot.docs.length} Dokumente`);
        
        const meldungen = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          _collection: disziplin
        }));
        alleMeldungen.push(...meldungen);
      } catch (e) {
        logError(`DEBUG: Fehler bei Collection ${disziplin}:`, getErrorMessage(e));
        throw e;
      }
    }
    
    let meldungen = alleMeldungen;
    
    logDebug('DEBUG: Alle Meldungen geladen:', meldungen.length);
    
    // Client-seitige Filterung nach clubId wenn angegeben
    if (clubId) {
      logDebug('DEBUG: Filtering by clubId:', clubId);
      const shootersSnapshot = await adminDb.collection('shooters').where('clubId', '==', clubId).get();
      const clubShooterIds = shootersSnapshot.docs.map(doc => doc.id);
      logDebug('DEBUG: Gefundene Schützen für Verein:', clubShooterIds);
      logDebug('DEBUG: Meldungen vor Filter:', meldungen.map(m => ({ schuetzeId: m.schuetzeId })));
      
      meldungen = meldungen.filter(meldung => clubShooterIds.includes(meldung.schuetzeId));
      logDebug('DEBUG: Meldungen nach Filter:', meldungen.length);
    } else {
      logDebug('DEBUG: Kein clubId-Filter - zeige alle Meldungen');
    }
    
    return NextResponse.json({
      success: true,
      data: meldungen
    });

  } catch (error) {
    logError('Fehler beim Laden der Meldungen:', error);
    return NextResponse.json({
      success: false,
      data: [],
      error: `Fehler beim Laden: ${getErrorMessage(error)}`
    }, { status: 500 });
  }
}
