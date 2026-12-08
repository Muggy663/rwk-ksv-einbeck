// src/app/api/km/mannschaften/generate/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { logError, logInfo, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { getShooterClubId, ermittleEinzelklasse, type KmAltersklasse } from '@/lib/utils/altersklassen';
import { ermittleRegelGruppe } from '@/lib/km/mannschaftsregeln';
import { requireKMSchreibzugriff } from '@/lib/auth/api-auth';

const KM_MANNSCHAFTEN_COLLECTION = 'km_mannschaften';

export async function POST(request: NextRequest) {
  try {
    // Nur Sportleiter und KM-Orga/Admin. Orga/Admin arbeiten über alle Vereine, Sportleiter nur für den eigenen.
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { saison, disziplinId } = body;
    
    if (!saison) {
      return NextResponse.json({
        success: false,
        error: 'Saison ist erforderlich'
      }, { status: 400 });
    }

    const db = adminDb;
    
    // Lade Meldungen aus der korrekten Collection
    const saisonSnapshot = await db.collection('km_saisons').doc(saison).get();
    const saisonData = saisonSnapshot.data();
    if (!saisonSnapshot.exists || !saisonData?.jahr) {
      return NextResponse.json({ success: false, error: 'Saison nicht gefunden oder ohne Jahr' }, { status: 400 });
    }
    
    // Bestimme Collection Name basierend auf Saison-Daten
    let collectionName = 'km_meldungen';
    if (saisonData?.collectionName) {
      collectionName = saisonData.collectionName;
    } else if (saisonData?.name) {
      // Generiere Collection Name aus Saison-Name und Jahr
      const name = saisonData.name.toLowerCase();
      const jahr = saisonData.jahr;
      
      if (name.includes('luftdruck') || name.includes('luftgewehr') || name.includes('luftpistole')) {
        collectionName = `km_meldungen_${jahr}_ld`;
      } else if (name.includes('kleinkaliber pistole') || name.includes('kkp')) {
        collectionName = `km_meldungen_${jahr}_kkp`;
      } else if (name.includes('kleinkaliber') || name.includes('kk')) {
        collectionName = `km_meldungen_${jahr}_kk`;
      } else {
        collectionName = `km_meldungen_${jahr}_kk`;
      }
    }
    
    logInfo('Collection Name:', { data: collectionName });
    
    const meldungenSnapshot = await db.collection(collectionName).get();
    const alleMeldungen = meldungenSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Array<{ id: string; [key: string]: any }>;
    
    logInfo('=== MANNSCHAFTS-DEBUG ===');
    logInfo('Gesuchte Saison:', { data: saison });
    logInfo('Anzahl Meldungen gesamt:', { data: alleMeldungen.length });
    logInfo('Beispiel Meldung:', { data: alleMeldungen[0] });
    
    // Filtere nach saisonId UND optional nach Disziplin
    let meldungen = alleMeldungen.filter(m => m.saisonId === saison);
    if (disziplinId) {
      meldungen = meldungen.filter(m => m.disziplinId === disziplinId);
      logInfo('Meldungen nach Disziplin-Filter:', { data: meldungen.length, disziplinId });
    }
    logInfo('Meldungen nach Saison-Filter:', { data: meldungen.length });
    
    if (meldungen.length === 0) {
      return NextResponse.json({
        success: false,
        error: 'Keine Meldungen für diese Saison gefunden'
      }, { status: 404 });
    }

    // Lade Schützen und Disziplinen
    const [schuetzenSnapshot, clubsSnapshot] = await Promise.all([
      db.collection('shooters').get(),
      db.collection('clubs').get()
    ]);
    
    // Lade alle Disziplinen (sie haben saison: '2026', nicht saisonId)
    const disziplinenSnapshot = await db.collection('km_disziplinen').get();
    // Altersklassen (Single Source of Truth) für datengetriebene Klassenermittlung
    const altersklassenSnapshot = await db.collection('km_altersklassen').get();
    
    const schuetzen = schuetzenSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Array<{ id: string; [key: string]: any }>;
    const disziplinen = disziplinenSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Array<{ id: string; [key: string]: any }>;
    const clubs = clubsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Array<{ id: string; [key: string]: any }>;
    const altersklassenListe = altersklassenSnapshot.docs.map(doc => doc.data()) as KmAltersklasse[];
    
    // Lade Mannschaftsregeln aus der Datenbank.
    // Gespeichert wird direkt unter system_config/mannschaftsregeln (Root-Felder),
    // daher hier per Doc-ID laden (früher fälschlich per where('type') gesucht).
    const mannschaftsregelnDoc = await db.collection('system_config').doc('mannschaftsregeln').get();
    const mannschaftsregeln = mannschaftsregelnDoc.exists ? (mannschaftsregelnDoc.data() || {}) : {};
    
    logInfo('Geladene Mannschaftsregeln:', { data: Object.keys(mannschaftsregeln).length });
    logInfo('Beispiel-Regel:', { data: Object.values(mannschaftsregeln)[0] });
    logInfo('Alle Regel-Keys:', { data: Object.keys(mannschaftsregeln) });
    
    // Mannschaftsregeln - Gruppiere nach echten Altersklassen
    const uebersprungen: { schuetzeId: string; name: string; grund: string }[] = [];
    const ueberspringe = (schuetze: any, schuetzeId: string, grund: string) => {
      uebersprungen.push({ schuetzeId, name: schuetze?.name || [schuetze?.firstName, schuetze?.lastName].filter(Boolean).join(' ') || schuetzeId, grund });
    };
    // Verein+Disziplin, in denen Schützen wegen FEHLENDER DATEN übersprungen wurden: dort wird nichts
    // ersetzt, sonst würden bestehende Mannschaften durch unvollständige ersetzt.
    const datenLuecke = new Set<string>();
    const gruppiert: Record<string, { vereinId: string; disziplin: any; gruppenKey: string; schuetzen: any[]; club: any }> = {};

    // Saison-Jahr (maßgeblich für die Altersklasse) aus den Saison-Daten,
    // nicht mehr aus einer Sportjahr-Heuristik.
    const sportjahr = Number(saisonData.jahr);
    
    logInfo('Starte Gruppierung von', { data: meldungen.length, meldungen: true });
    logInfo('Sportjahr (Saison):', { data: sportjahr });
    
    // Fixierte Mannschaften bleiben unangetastet: ihre Schuetzen kommen nicht in den Pool, ihre Namen sind belegt.
    const fixierteSnapshot = await db.collection(KM_MANNSCHAFTEN_COLLECTION).where('saison', '==', saison).get();
    const fixierteSchuetzen = new Set<string>();
    const fixierteNamen = new Set<string>();
    fixierteSnapshot.docs.forEach(d => {
      const t = d.data();
      if (t.fixiert !== true) return;
      if (typeof t.name === 'string') fixierteNamen.add(t.name);
      for (const sid of (t.schuetzenIds || [])) fixierteSchuetzen.add(`${t.disziplinId}_${sid}`);
    });
    for (const meldung of meldungen) {
      if (fixierteSchuetzen.has(`${meldung.disziplinId}_${meldung.schuetzeId}`)) continue;
      const schuetze = schuetzen.find(s => s.id === meldung.schuetzeId);
      const disziplin = disziplinen.find(d => d.id === meldung.disziplinId);
      
      if (!schuetze || !disziplin) {
        const vLuecke = schuetze ? getShooterClubId(schuetze) : undefined;
        if (vLuecke && (auth.isOrga || auth.clubIds.includes(vLuecke))) datenLuecke.add(`${vLuecke}__${meldung.disziplinId}`);
        ueberspringe(schuetze, String(meldung.schuetzeId), !schuetze ? 'Schütze nicht gefunden' : 'Disziplin nicht gefunden');
        continue;
      }
      const vereinId = getShooterClubId(schuetze);
      if (!vereinId) {
        ueberspringe(schuetze, schuetze.id, 'Kein Verein hinterlegt');
        continue;
      }

      // Sportleiter erzeugen (und ersetzen) nur Mannschaften des eigenen Vereins.
      if (!auth.isOrga && !auth.clubIds.includes(vereinId)) continue;
      
      const age = sportjahr - (schuetze.birthYear || 0);
      const istAuflage = !!disziplin.auflage;
      const spoNummer = disziplin.spoNummer || '';

      // Lichtgewehr (11.x) 6-11 Jahre: keine Mannschaftswertung → überspringen
      if (spoNummer.startsWith('11.') && age >= 6 && age <= 11) {
        ueberspringe(schuetze, schuetze.id, 'Lichtgewehr 6-11 Jahre: keine Mannschaftswertung');
        continue;
      }

      // --- EINZEL-ALTERSKLASSE (datengetrieben aus km_altersklassen) ---
      const altersklasse = ermittleEinzelklasse({
        birthYear: schuetze.birthYear,
        gender: schuetze.gender,
        auflage: istAuflage,
        spoNummer,
        saisonJahr: sportjahr,
        altersklassen: altersklassenListe,
        altersgenehmigung: !!schuetze.sondergenehmigung
      });

      // Keine startberechtigte Klasse → kein Team
      if (!altersklasse) {
        datenLuecke.add(`${vereinId}__${meldung.disziplinId}`);
        ueberspringe(schuetze, schuetze.id, 'Keine startberechtigte Altersklasse (Geburtsjahr, Geschlecht oder Klassen fehlen)');
        continue;
      }

      // --- MANNSCHAFTS-GRUPPIERUNG (aus system_config/mannschaftsregeln) ---
      // Maßgeblich sind die Mannschaftsregeln (Seite /km-orga/mannschaftsregeln).
      // Disziplin ohne hinterlegte Regel: Nur Schützen derselben Einzelklasse bilden eine Mannschaft (keine Mischung).
      const regel = ermittleRegelGruppe(spoNummer, altersklasse);
      if (regel.art === 'keineMannschaft' || regel.art === 'nichtErlaubt') {
        ueberspringe(schuetze, schuetze.id, regel.art === 'keineMannschaft' ? 'Für diese Disziplin/Klasse gibt es keine Mannschaft' : 'Mannschaftswertung für diese Klasse nicht erlaubt');
        continue;
      }
      const gruppenKey = regel.art === 'gruppe' ? regel.name : altersklasse;
      
      const key = `${vereinId}_${disziplin.id}_${gruppenKey}`;
      if (!gruppiert[key]) {
        gruppiert[key] = {
          vereinId,
          disziplin,
          gruppenKey,
          schuetzen: [],
          club: clubs.find(c => c.id === vereinId)
        };
      }
      
      gruppiert[key].schuetzen.push({
        ...schuetze,
        meldungId: meldung.id,
        altersklasse
      });
    }
    
    // Erstelle Teams - alle Gruppen mit 3+ Schützen
    const teams = [];
    
    for (const [, gruppe] of Object.entries(gruppiert)) {
      const { vereinId, disziplin, gruppenKey, schuetzen: verfuegbareSchuetzen, club } = gruppe;
      // Unvollständige Daten in diesem Verein/Disziplin: weder neu bilden noch ersetzen (sonst doppelt)
      if (datenLuecke.has(`${vereinId}__${disziplin.id}`)) continue;
      
      if (verfuegbareSchuetzen.length >= 3) {
        let teamNummer = 1;
        for (let i = 0; i < verfuegbareSchuetzen.length; i += 3) {
          const teamMitglieder = verfuegbareSchuetzen.slice(i, i + 3);
          
          if (teamMitglieder.length === 3) {
            let teamName = `${club?.name || 'Unbekannt'} ${disziplin.spoNummer} ${gruppenKey} ${teamNummer}`;
            while (fixierteNamen.has(teamName)) {
              teamNummer++;
              teamName = `${club?.name || 'Unbekannt'} ${disziplin.spoNummer} ${gruppenKey} ${teamNummer}`;
            }
            
            teams.push({
              name: teamName,
              vereinId,
              disziplinId: disziplin.id,
              disziplinName: disziplin.name,
              spoNummer: disziplin.spoNummer,
              wettkampfklasse: gruppenKey,
              mitglieder: teamMitglieder,
              vollstaendig: true,
              saison
            });
            
            teamNummer++;
          }
        }
      }
    }
    
    logInfo('Erstellte Teams:', { data: teams.length });
    logInfo('Teams Details:', { data: teams.map(t => ({ name: t.name, mitglieder: t.mitglieder?.length })) });
    
    if (teams.length === 0) {
      logInfo('Keine Teams erstellt - Debug Info:');
      logInfo('Gruppiert Keys:', { data: Object.keys(gruppiert) });
      for (const [key, gruppe] of Object.entries(gruppiert)) {
        logInfo(`Gruppe ${key}:`, {
          vereinId: gruppe.vereinId,
          disziplin: gruppe.disziplin?.name,
          schuetzenAnzahl: Object.values(gruppe.schuetzen).flat().length
        });
      }
    }
    
    // Sicherheitsbremse: Entsteht keine einzige Mannschaft, obwohl Schützen wegen fehlender Daten
    // übersprungen wurden (z. B. Altersklassen nicht hinterlegt), wird NICHTS gelöscht.
    if (teams.length === 0 && uebersprungen.length > 0) {
      return NextResponse.json({
        success: true,
        data: [],
        uebersprungen,
        message: 'Keine Mannschaften gebildet. Bestehende Mannschaften wurden nicht verändert. Gründe siehe Liste der übersprungenen Schützen.'
      });
    }

    // Ersetzt werden nur nicht fixierte Mannschaften eines Vereins in einer Disziplin, in der
    // DIESER Verein Meldungen hat. Sportleiter nur im eigenen Verein.
    const vereinDisziplin = new Set<string>();
    for (const m of meldungen) {
      const s = schuetzen.find(x => x.id === m.schuetzeId);
      const v = s ? getShooterClubId(s) : undefined;
      if (v) vereinDisziplin.add(`${v}__${m.disziplinId}`);
    }
    datenLuecke.forEach(k => vereinDisziplin.delete(k));
    const existingTeamsSnapshot = await db.collection(KM_MANNSCHAFTEN_COLLECTION)
      .where('saison', '==', saison)
      .get();
    type Op = { art: 'delete'; ref: FirebaseFirestore.DocumentReference } | { art: 'set'; ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> };
    const loeschOps: Op[] = [];
    existingTeamsSnapshot.docs.forEach(doc => {
      const teamData = doc.data();
      const teamVerein = teamData.vereinId || teamData.clubId;
      if (!auth.isOrga && !auth.clubIds.includes(teamVerein)) return;
      if (teamData.fixiert === true) return;
      if (vereinDisziplin.has(`${teamVerein}__${teamData.disziplinId}`)) {
        loeschOps.push({ art: 'delete', ref: doc.ref });
      }
    });
    // Erst neue anlegen, dann alte löschen: Bricht etwas ab, fehlen keine Mannschaften (höchstens doppelte)
    const ops: Op[] = [];
    for (const team of teams) {
      ops.push({
        art: 'set',
        ref: db.collection(KM_MANNSCHAFTEN_COLLECTION).doc(),
        data: {
          name: team.name,
          vereinId: team.vereinId,
          clubId: team.vereinId,
          disziplinId: team.disziplinId,
          schuetzenIds: team.mitglieder.map(m => m.id),
          wettkampfklassen: [team.wettkampfklasse],
          saison,
          createdAt: FieldValue.serverTimestamp()
        }
      });
    }
    ops.push(...loeschOps);
    // Firestore erlaubt max. 500 Operationen pro Batch: in Blöcken zu 400 schreiben.
    const BLOCK = 400;
    for (let i = 0; i < ops.length; i += BLOCK) {
      const batch = db.batch();
      for (const op of ops.slice(i, i + BLOCK)) {
        if (op.art === 'delete') batch.delete(op.ref);
        else batch.set(op.ref, op.data);
      }
      await batch.commit();
    }
    return NextResponse.json({
      success: true,
      data: teams,
      uebersprungen,
      message: datenLuecke.size > 0
        ? `${teams.length} Mannschaften automatisch generiert. In ${datenLuecke.size} Verein/Disziplin-Kombination(en) fehlen Daten, dort wurde nichts verändert.`
        : `${teams.length} Mannschaften automatisch generiert`
    });
    
  } catch (error) {
    logError('Fehler beim Generieren der Mannschaften:', error);
    return NextResponse.json({
      success: false,
      error: `Fehler: ${getErrorMessage(error)}`
    }, { status: 500 });
  }
}