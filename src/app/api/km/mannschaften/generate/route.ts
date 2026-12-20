// src/app/api/km/mannschaften/generate/route.ts
// Automatisches Bilden der KM-Mannschaften. modus 'vorschau' (Standard) schreibt nichts,
// 'anwenden' schreibt die neuen Mannschaften und löscht die ersetzten (vorher Kopie im Papierkorb).
import { NextRequest, NextResponse } from 'next/server';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import type { KmAltersklasse } from '@/lib/utils/altersklassen';
import { requireKMSchreibzugriff } from '@/lib/auth/api-auth';
import { ladeSaison } from '@/lib/km/saison-server';
import { KmSaisonFehler, istSaisonAktiv, meldungenCollectionOderFehler, pruefeMannschaftenAenderbar } from '@/lib/km/saison';
import { erstellePlan, type PlanBestehendesTeam, type PlanDisziplin, type PlanMeldung, type PlanSchuetze, type PlanVerein } from '@/lib/km/mannschaft-plan';

const KM_MANNSCHAFTEN_COLLECTION = 'km_mannschaften';
const KM_PAPIERKORB_COLLECTION = 'km_mannschaften_papierkorb';

export async function POST(request: NextRequest) {
  try {
    // Nur Sportleiter und KM-Orga/Admin.
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => ({}));
    const saisonId: unknown = body?.saison;
    const disziplinId: string | undefined = typeof body?.disziplinId === 'string' && body.disziplinId ? body.disziplinId : undefined;
    const clubId: string | undefined = typeof body?.clubId === 'string' && body.clubId ? body.clubId : undefined;
    const modus = body?.modus === undefined || body?.modus === null ? 'vorschau' : body.modus;
    if (modus !== 'vorschau' && modus !== 'anwenden') {
      return NextResponse.json({ success: false, error: 'Unbekannter Modus. Erlaubt sind "vorschau" und "anwenden".' }, { status: 400 });
    }
    if (!saisonId || typeof saisonId !== 'string') {
      return NextResponse.json({ success: false, error: 'Saison ist erforderlich' }, { status: 400 });
    }

    // Saison laden und prüfen, ob der Aufrufer Mannschaften ändern darf (auch für die Vorschau).
    const saison = await ladeSaison(saisonId);
    const erlaubt = pruefeMannschaftenAenderbar(saison, auth);
    if (!erlaubt.ok) {
      return NextResponse.json({ success: false, error: erlaubt.error }, { status: erlaubt.status });
    }
    if (!saison) {
      return NextResponse.json({ success: false, error: 'Saison nicht gefunden.' }, { status: 404 });
    }
    const saisonJahr = Number(saison.jahr);
    if (!Number.isInteger(saisonJahr)) {
      return NextResponse.json({ success: false, error: 'Die Saison hat kein Jahr. Bitte in der KM-Orga unter „Saisons“ ergänzen.' }, { status: 400 });
    }

    // Verein bestimmen: Sportleiter nur der eigene, KM-Orga optional ein bestimmter oder alle.
    let erlaubteVereine: string[] | null;
    if (auth.isOrga) {
      erlaubteVereine = clubId ? [clubId] : null;
    } else if (clubId) {
      if (!auth.clubIds.includes(clubId)) {
        return NextResponse.json({ success: false, error: 'Mannschaften können nur für den eigenen Verein gebildet werden.' }, { status: 403 });
      }
      erlaubteVereine = [clubId];
    } else if (auth.clubIds.length === 1) {
      erlaubteVereine = [auth.clubIds[0]];
    } else if (auth.clubIds.length === 0) {
      return NextResponse.json({ success: false, error: 'Dir ist kein Verein zugeordnet.' }, { status: 403 });
    } else {
      return NextResponse.json({ success: false, error: 'Bitte zuerst den Verein wählen.' }, { status: 400 });
    }

    // Meldungen aus der Collection der Saison (nie raten)
    const collectionName = meldungenCollectionOderFehler(saison);
    const [meldungenSnapshot, schuetzenSnapshot, clubsSnapshot, disziplinenSnapshot, altersklassenSnapshot, teamsSnapshot] = await Promise.all([
      adminDb.collection(collectionName).get(),
      adminDb.collection('shooters').get(),
      adminDb.collection('clubs').get(),
      adminDb.collection('km_disziplinen').get(),
      adminDb.collection('km_altersklassen').get(),
      adminDb.collection(KM_MANNSCHAFTEN_COLLECTION).where('saison', '==', saisonId).get(),
    ]);
    const meldungen = meldungenSnapshot.docs.map(d => ({ id: d.id, ...d.data() })) as PlanMeldung[];
    if (!meldungen.some(m => m.saisonId === saisonId)) {
      return NextResponse.json({ success: false, error: 'Keine Meldungen für diese Saison gefunden' }, { status: 404 });
    }
    const bestehendeDocs = teamsSnapshot.docs;
    const bestehendeTeams = bestehendeDocs.map(d => ({ id: d.id, ...d.data() })) as PlanBestehendesTeam[];

    const plan = erstellePlan({
      saisonId,
      saisonJahr,
      disziplinId,
      erlaubteVereine,
      meldungen,
      schuetzen: schuetzenSnapshot.docs.map(d => ({ id: d.id, ...d.data() })) as PlanSchuetze[],
      disziplinen: disziplinenSnapshot.docs.map(d => ({ id: d.id, ...d.data() })) as PlanDisziplin[],
      vereine: clubsSnapshot.docs.map(d => ({ id: d.id, ...(d.data() as { name?: string }) })) as PlanVerein[],
      altersklassen: altersklassenSnapshot.docs.map(d => d.data()) as KmAltersklasse[],
      bestehendeTeams,
    });

    if (auth.isOrga && !istSaisonAktiv(saison)) {
      plan.warnungen.unshift('Diese Saison ist nicht aktiv. Du änderst sie als KM-Orga trotzdem.');
    }

    if (modus === 'vorschau') {
      return NextResponse.json({ success: true, modus, ...plan });
    }

    // Anwenden gilt nur für genau die Vorschau, die der Nutzer gesehen hat.
    if (typeof body?.erwartetSignatur !== 'string' || !body.erwartetSignatur) {
      return NextResponse.json({ success: false, error: 'Bitte zuerst die Vorschau ansehen und dann übernehmen.' }, { status: 400 });
    }
    if (body.erwartetSignatur !== plan.signatur) {
      return NextResponse.json({
        success: false,
        code: 'PLAN_GEAENDERT',
        error: 'Die Mannschaften oder Meldungen haben sich seit der Vorschau geändert. Bitte die neue Vorschau ansehen.',
      }, { status: 409 });
    }
    // Anwenden: Entsteht kein neues Team, wird nichts gelöscht.
    if (plan.neueTeams.length === 0) {
      return NextResponse.json({
        success: true,
        modus,
        ...plan,
        ersetzt: [],
        message: 'Es konnten keine Mannschaften gebildet werden, bestehende Mannschaften wurden nicht verändert.',
      });
    }

    type Op =
      | { art: 'delete'; ref: FirebaseFirestore.DocumentReference }
      | { art: 'set'; ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> };
    // Erst neue anlegen und Kopien in den Papierkorb legen, dann alte löschen:
    // Bricht etwas ab, fehlen keine Mannschaften (höchstens doppelte).
    const ops: Op[] = [];
    for (const team of plan.neueTeams) {
      ops.push({
        art: 'set',
        ref: adminDb.collection(KM_MANNSCHAFTEN_COLLECTION).doc(),
        data: {
          name: team.name,
          vereinId: team.vereinId,
          clubId: team.vereinId,
          disziplinId: team.disziplinId,
          schuetzenIds: team.schuetzen.map(s => s.id),
          wettkampfklassen: [team.gruppe],
          saison: saisonId,
          fixiert: false,
          createdAt: FieldValue.serverTimestamp(),
        },
      });
    }
    const ersetzteIds = new Set(plan.ersetzt.map(t => t.teamId));
    const zuLoeschen = bestehendeDocs.filter(d => ersetzteIds.has(d.id));
    for (const d of zuLoeschen) {
      ops.push({
        art: 'set',
        ref: adminDb.collection(KM_PAPIERKORB_COLLECTION).doc(),
        data: { ...d.data(), originalId: d.id, geloeschtAm: FieldValue.serverTimestamp(), geloeschtVon: auth.uid, grund: 'neu gebildet' },
      });
    }
    for (const d of zuLoeschen) ops.push({ art: 'delete', ref: d.ref });

    // Firestore erlaubt max. 500 Operationen pro Batch: in Blöcken zu 400 schreiben.
    const BLOCK = 400;
    for (let i = 0; i < ops.length; i += BLOCK) {
      const batch = adminDb.batch();
      for (const op of ops.slice(i, i + BLOCK)) {
        if (op.art === 'delete') batch.delete(op.ref);
        else batch.set(op.ref, op.data);
      }
      await batch.commit();
    }

    return NextResponse.json({
      success: true,
      modus,
      ...plan,
      message: `${plan.neueTeams.length === 1 ? '1 Mannschaft' : `${plan.neueTeams.length} Mannschaften`} gebildet${plan.ersetzt.length > 0 ? `, ${plan.ersetzt.length === 1 ? '1 alte ersetzt' : `${plan.ersetzt.length} alte ersetzt`}` : ''}.`,
    });
  } catch (error) {
    if (error instanceof KmSaisonFehler) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    logError('Fehler beim Bilden der Mannschaften:', error);
    return NextResponse.json({
      success: false,
      error: `Fehler: ${getErrorMessage(error)}`,
    }, { status: 500 });
  }
}
