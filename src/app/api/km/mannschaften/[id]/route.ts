// src/app/api/km/mannschaften/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { requireKMSchreibzugriff } from '@/lib/auth/api-auth';
import { ladeSaison } from '@/lib/km/saison-server';
import { KmSaisonFehler, pruefeMannschaftenAenderbar } from '@/lib/km/saison';
import { pruefeSchuetzenListe } from '@/lib/km/mannschaft-pruefung-server';

const KM_MANNSCHAFTEN_COLLECTION = 'km_mannschaften';
const KM_PAPIERKORB_COLLECTION = 'km_mannschaften_papierkorb';

interface TeamDaten {
  vereinId?: string;
  clubId?: string;
  disziplinId?: string;
  saison?: string;
  schuetzenIds?: string[];
  fixiert?: boolean;
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const { schuetzenIds, fixiert } = body || {};

    if (!id) {
      return NextResponse.json({
        success: false,
        error: 'Mannschafts-ID fehlt'
      }, { status: 400 });
    }
    if (schuetzenIds !== undefined && (!Array.isArray(schuetzenIds) || schuetzenIds.some((x: unknown) => typeof x !== 'string' || !x))) {
      return NextResponse.json({ success: false, error: 'Die Schützenliste ist ungültig.' }, { status: 400 });
    }

    const teamRef = adminDb.collection(KM_MANNSCHAFTEN_COLLECTION).doc(id);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists) {
      return NextResponse.json({ success: false, error: 'Mannschaft nicht gefunden' }, { status: 404 });
    }
    const team = teamSnap.data() as TeamDaten;

    // Sportleiter ändern nur Mannschaften des eigenen Vereins (Orga/Admin alle).
    const teamVerein = team.vereinId || team.clubId || '';
    if (!auth.isOrga && !auth.clubIds.includes(teamVerein)) {
      return NextResponse.json({ success: false, error: 'Diese Mannschaft gehört nicht zu deinem Verein.' }, { status: 403 });
    }

    // Saison der Mannschaft: Sportleiter nur in einer aktiven Saison bis zum Meldeschluss (auch für "fest"/"lösen").
    const saison = await ladeSaison(team.saison);
    const erlaubt = pruefeMannschaftenAenderbar(saison, auth);
    if (!erlaubt.ok) {
      return NextResponse.json({ success: false, error: erlaubt.error }, { status: erlaubt.status });
    }

    // Nur mitgeschickte Felder ändern (fixiert allein darf die Schützen nicht leeren)
    const update: Record<string, unknown> = { updatedAt: new Date() };
    let warnungen: string[] = [];
    if (schuetzenIds !== undefined) {
      const bisher = Array.isArray(team.schuetzenIds) ? team.schuetzenIds : [];
      const geaendert = bisher.length !== schuetzenIds.length || bisher.some((x, i) => x !== schuetzenIds[i]);
      if (geaendert) {
        if (!saison) {
          return NextResponse.json({ success: false, error: 'Die Saison dieser Mannschaft wurde nicht gefunden.' }, { status: 400 });
        }
        const pruefung = await pruefeSchuetzenListe({
          saison,
          team: { id, vereinId: teamVerein, disziplinId: team.disziplinId || '', schuetzenIds: bisher },
          neueIds: schuetzenIds,
          istOrga: auth.isOrga,
        });
        if (!pruefung.ok) {
          return NextResponse.json({ success: false, error: pruefung.error }, { status: pruefung.status });
        }
        warnungen = pruefung.warnungen;
        update.schuetzenIds = schuetzenIds;
        // Von Hand geändert: automatisch fest, außer der Aufrufer sagt ausdrücklich etwas anderes.
        if (typeof fixiert !== 'boolean') {
          update.fixiert = true;
          update.manuellGeaendert = true;
        }
      }
    }
    if (typeof fixiert === 'boolean') update.fixiert = fixiert;

    await teamRef.update(update);

    return NextResponse.json({
      success: true,
      message: 'Mannschaft erfolgreich aktualisiert',
      fixiert: typeof update.fixiert === 'boolean' ? update.fixiert : team.fixiert === true,
      warnungen
    });
  } catch (error) {
    if (error instanceof KmSaisonFehler) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    logError('Fehler beim Aktualisieren der Mannschaft:', error);
    return NextResponse.json({
      success: false,
      error: getErrorMessage(error)
    }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    if (!id) {
      return NextResponse.json({
        success: false,
        error: 'Mannschafts-ID fehlt'
      }, { status: 400 });
    }

    const teamRef = adminDb.collection(KM_MANNSCHAFTEN_COLLECTION).doc(id);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists) {
      return NextResponse.json({ success: false, error: 'Mannschaft nicht gefunden' }, { status: 404 });
    }
    const team = teamSnap.data() as TeamDaten;

    // Sportleiter löschen nur Mannschaften des eigenen Vereins (Orga/Admin alle).
    const teamVerein = team.vereinId || team.clubId || '';
    if (!auth.isOrga && !auth.clubIds.includes(teamVerein)) {
      return NextResponse.json({ success: false, error: 'Diese Mannschaft gehört nicht zu deinem Verein.' }, { status: 403 });
    }

    const saison = await ladeSaison(team.saison);
    const erlaubt = pruefeMannschaftenAenderbar(saison, auth);
    if (!erlaubt.ok) {
      return NextResponse.json({ success: false, error: erlaubt.error }, { status: erlaubt.status });
    }

    // Kopie in den Papierkorb und Löschen im selben Batch
    const batch = adminDb.batch();
    batch.set(adminDb.collection(KM_PAPIERKORB_COLLECTION).doc(), {
      ...teamSnap.data(),
      originalId: id,
      geloeschtAm: FieldValue.serverTimestamp(),
      geloeschtVon: auth.uid,
      grund: 'gelöscht'
    });
    batch.delete(teamRef);
    await batch.commit();

    return NextResponse.json({
      success: true,
      message: 'Mannschaft erfolgreich gelöscht'
    });
  } catch (error) {
    logError('Fehler beim Löschen der Mannschaft:', error);
    return NextResponse.json({
      success: false,
      error: `Fehler: ${getErrorMessage(error)}`
    }, { status: 500 });
  }
}
