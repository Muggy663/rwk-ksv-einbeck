// src/app/api/km/david21-export/route.ts
// API Route für David21 Export

import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/utils/secure-logger';
import { David21Service } from '@/lib/services/david21-service';
import { adminDb } from '@/lib/firebase/admin';
import { requireKMOrga } from '@/lib/auth/api-auth';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireKMOrga(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const body = await request.json();
    const { startlisteId, wettkampfId, datum, startzeit } = body;

    if (!startlisteId) {
      return NextResponse.json(
        { success: false, error: 'Startliste-ID erforderlich' },
        { status: 400 }
      );
    }

    if (!datum || !startzeit || Number.isNaN(new Date(datum).getTime())) {
      return NextResponse.json({ success: false, error: 'Datum und Startzeit erforderlich' }, { status: 400 });
    }

    // Lade gespeicherte Startliste und Vereine direkt aus Firestore
    const [startlisteDoc, vereineSnapshot] = await Promise.all([
      adminDb.collection('km_startlisten_v2').doc(startlisteId).get(),
      adminDb.collection('clubs').get()
    ]);
    
    if (!startlisteDoc.exists) {
      return NextResponse.json(
        { success: false, error: 'Startliste nicht gefunden' },
        { status: 404 }
      );
    }
    
    const startliste = { id: startlisteDoc.id, ...startlisteDoc.data() } as { id: string; [key: string]: any };
    const vereine: Record<string, any> = {};
    vereineSnapshot.docs.forEach(doc => {
      vereine[doc.id] = doc.data().name;
    });

    if (!startliste || !startliste.startliste) {
      return NextResponse.json(
        { success: false, error: 'Startliste hat keine Daten' },
        { status: 404 }
      );
    }

    // Saisonjahr aus der Saison der Startliste (Alter = Saisonjahr - Geburtsjahr)
    const saisonDoc = startliste.saison
      ? await adminDb.collection('km_saisons').doc(String(startliste.saison)).get()
      : null;
    const saisonJahr = Number(saisonDoc?.data()?.jahr);
    if (!saisonJahr) {
      return NextResponse.json(
        { success: false, error: 'Saisonjahr der Startliste nicht ermittelbar' },
        { status: 422 }
      );
    }

    // Lade Schützen-Daten, Disziplinen und Altersklassen
    const [schuetzenSnapshot, disziplinenSnapshot, altersklassenSnapshot] = await Promise.all([
      adminDb.collection('shooters').get(),
      adminDb.collection('km_disziplinen').get(),
      adminDb.collection('km_altersklassen').get()
    ]);

    const schuetzenMap: Record<string, any> = {};
    schuetzenSnapshot.docs.forEach(doc => {
      schuetzenMap[doc.id] = doc.data();
    });

    const disziplinenMap: Record<string, any> = {};
    const spoNachName: Record<string, string> = {};
    disziplinenSnapshot.docs.forEach(doc => {
      const data = doc.data();
      if (data.name && data.spoNummer) spoNachName[data.name] = data.spoNummer;
      // Erstelle Map für alle Schusszahlen einer Disziplin
      if (data.schusszahlen && Array.isArray(data.schusszahlen)) {
        data.schusszahlen.forEach((schuss: any) => {
          if (schuss.kennziffer) {
            const key = `${data.name}_${schuss.schusszahl}_${schuss.altersklassen?.join('_') || 'alle'}`;
            disziplinenMap[key] = {
              spoNummer: data.spoNummer,
              kennziffer: schuss.kennziffer
            };
          }
        });
      }
      // Fallback: Erste Kennziffer als Standard
      if (!disziplinenMap[data.name] && data.schusszahlen?.[0]?.kennziffer) {
        disziplinenMap[data.name] = {
          spoNummer: data.spoNummer,
          kennziffer: data.schusszahlen[0].kennziffer
        };
      }
    });

    // Klassen-ID aus km_altersklassen anhand des bei der Meldung gespeicherten Klassennamens
    const klassenIdNachName: Record<string, number> = {};
    altersklassenSnapshot.docs.forEach(doc => {
      const data = doc.data();
      if (data.name && typeof data.klassenId === 'number') klassenIdNachName[data.name] = data.klassenId;
    });

    // Konvertiere Startliste zu David21 Format. Fehlende Daten werden nicht erfunden,
    // sondern je Starter gesammelt und mit 422 zurückgemeldet.
    const probleme: { name: string; fehlt: string[] }[] = [];
    const startlistEntries: any[] = [];
    (startliste.startliste as any[]).forEach((starter: any, index: number) => {
      const fehlt: string[] = [];
      const anzeigeName = starter.name || starter.schuetzeName || `Starter ${index + 1}`;
      const schuetze = starter.schuetzeId ? schuetzenMap[starter.schuetzeId] : undefined;
      if (!starter.schuetzeId) fehlt.push('schuetzeId (Startliste neu erzeugen)');
      else if (!schuetze) fehlt.push('Schütze nicht gefunden');

      const vorname = schuetze?.firstName;
      const nachname = schuetze?.lastName;
      if (schuetze && (!vorname || !nachname)) fehlt.push('Vor-/Nachname');
      const geburtsjahr = Number(schuetze?.birthYear);
      if (schuetze && !geburtsjahr) fehlt.push('Geburtsjahr');
      const geschlecht = schuetze?.gender === 'female' ? 'W' : schuetze?.gender === 'male' ? 'M' : null;
      if (schuetze && !geschlecht) fehlt.push('Geschlecht');

      const klasseName = starter.altersklasse;
      const klassenId = klasseName && klasseName !== 'Unbekannt' ? klassenIdNachName[klasseName] : undefined;
      if (!klasseName || klasseName === 'Unbekannt') fehlt.push('Altersklasse der Meldung');
      else if (klassenId === undefined) fehlt.push(`Klassen-ID für "${klasseName}"`);

      const disziplinName = starter.disziplin || starter.discipline;
      if (!disziplinName) fehlt.push('Disziplin');
      if (!starter.verein) fehlt.push('Verein');

      let disziplinCode: string | undefined;
      if (geburtsjahr && disziplinName) {
        const alter = saisonJahr - geburtsjahr;
        // Schusszahl nach Alter (Schüler/Jugend 20, sonst 40)
        const schusszahl = alter <= 16 ? 20 : 40;
        let disziplinData: any = null;
        for (const [key, data] of Object.entries(disziplinenMap)) {
          if (key.includes(disziplinName) && key.includes(`_${schusszahl}_`)) {
            disziplinData = data;
            break;
          }
        }
        if (!disziplinData) disziplinData = disziplinenMap[disziplinName];
        disziplinCode = disziplinData?.kennziffer;
        if (!disziplinCode) fehlt.push(`Kennziffer für "${disziplinName}" (${schusszahl} Schuss)`);
      }

      if (fehlt.length > 0) {
        probleme.push({ name: anzeigeName, fehlt });
        return;
      }

      startlistEntries.push({
        startNummer: index + 1,
        nachname,
        vorname,
        vereinsNummer: 1,
        vereinsName: starter.verein,
        geburtsjahr,
        geschlecht,
        wettkampfklasse: klasseName,
        disziplin: disziplinName,
        klassenId,
        disziplinCode,
        stand: starter.stand || (index + 1).toString()
      });
    });

    // SPO-Nummer der ersten Disziplin aus der Datenbank (nicht aus dem Namen geraten)
    const ersteDisziplin = startliste.startliste[0]?.disziplin;
    const spoNummer = ersteDisziplin ? spoNachName[ersteDisziplin] : undefined;
    if (!spoNummer) {
      probleme.push({ name: 'Wettkampf', fehlt: [`SPO-Nummer der Disziplin "${ersteDisziplin ?? ''}"`] });
    }

    if (probleme.length > 0 || !spoNummer) {
      return NextResponse.json(
        { success: false, error: 'Export nicht möglich: Für einzelne Starter fehlen Daten.', probleme },
        { status: 422 }
      );
    }
    // Generiere kurze Wettkampf-ID im Format W111_K10_YYMMDD_HHMM
    const datumObj = new Date(datum);
    const year = datumObj.getFullYear().toString().slice(-2);
    const month = (datumObj.getMonth() + 1).toString().padStart(2, '0');
    const day = datumObj.getDate().toString().padStart(2, '0');
    const time = startzeit.replace(':', '');
    const korrekteWettkampfId = `W111_K10_${year}${month}${day}_${time}`;
    
    // Kurzer Dateiname für Linux-Kompatibilität
    const kurzeWettkampfId = `KM${year}${month}${day}`;
    
    // Generiere TXT Datei
    const txtContent = David21Service.generateStartlist(startlistEntries, korrekteWettkampfId);
    
    // Generiere CTL Datei
    const ctlContent = David21Service.generateControlFile(
      wettkampfId,
      spoNummer,
      new Date(datum),
      startzeit,
      startlistEntries.length
    );

    // Kurze Dateinamen generieren für Linux
    const baseFilename = `${kurzeWettkampfId}_${spoNummer.replace('.', '')}_${time}.TXT`;

    return NextResponse.json({
      success: true,
      files: {
        txt: {
          filename: baseFilename,
          content: txtContent
        },
        ctl: {
          filename: baseFilename.replace('.TXT', '.CTL'),
          content: ctlContent
        }
      },
      teilnehmerAnzahl: startlistEntries.length
    });

  } catch (error) {
    logError('David21 Export Error:', error);
    return NextResponse.json(
      { success: false, error: 'Export fehlgeschlagen' },
      { status: 500 }
    );
  }
}
