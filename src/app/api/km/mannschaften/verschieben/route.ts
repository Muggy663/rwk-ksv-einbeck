// src/app/api/km/mannschaften/verschieben/route.ts
// Schütze per Drag-and-drop von einer Mannschaft in eine andere (oder aus/in "Noch ohne Mannschaft") verschieben.
// Beide Mannschaften werden in einem Schritt geändert, damit der Schütze nie doppelt oder gar nicht dasteht.
import { NextRequest, NextResponse } from 'next/server';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { requireKMSchreibzugriff } from '@/lib/auth/api-auth';
import { ladeSaison } from '@/lib/km/saison-server';
import { KmSaisonFehler, pruefeMannschaftenAenderbar } from '@/lib/km/saison';
import { pruefeSchuetzenListe } from '@/lib/km/mannschaft-pruefung-server';
import { berechneVerschiebung, MANNSCHAFT_MAX_BEIM_VERSCHIEBEN } from '@/lib/km/mannschaft-verschieben';

const KM_MANNSCHAFTEN_COLLECTION = 'km_mannschaften';

interface TeamDaten {
  vereinId?: string;
  clubId?: string;
  disziplinId?: string;
  saison?: string;
  schuetzenIds?: string[];
}

const fehler = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

export async function POST(request: NextRequest) {
  try {
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) return fehler(auth.error, auth.status);

    const body = await request.json().catch(() => ({}));
    const schuetzeId = typeof body?.schuetzeId === 'string' ? body.schuetzeId : '';
    const vonId = typeof body?.vonId === 'string' && body.vonId ? body.vonId : null;
    const nachId = typeof body?.nachId === 'string' && body.nachId ? body.nachId : null;
    if (!schuetzeId || (!vonId && !nachId)) return fehler('Schütze oder Mannschaft fehlt.', 400);
    if (vonId && vonId === nachId) return fehler('Quelle und Ziel sind dieselbe Mannschaft.', 400);

    const vonRef = vonId ? adminDb.collection(KM_MANNSCHAFTEN_COLLECTION).doc(vonId) : null;
    const nachRef = nachId ? adminDb.collection(KM_MANNSCHAFTEN_COLLECTION).doc(nachId) : null;
    const [vonSnap, nachSnap] = await Promise.all([vonRef?.get(), nachRef?.get()]);
    if (vonRef && !vonSnap?.exists) return fehler('Die Ausgangs-Mannschaft gibt es nicht mehr. Bitte lade die Seite neu.', 404);
    if (nachRef && !nachSnap?.exists) return fehler('Die Ziel-Mannschaft gibt es nicht mehr. Bitte lade die Seite neu.', 404);
    const von = vonSnap?.exists ? (vonSnap.data() as TeamDaten) : null;
    const nach = nachSnap?.exists ? (nachSnap.data() as TeamDaten) : null;
    const teams = [von, nach].filter((t): t is TeamDaten => !!t);

    // Beide Mannschaften: gleicher Verein, gleiche Disziplin, gleiche Saison; Sportleiter nur im eigenen Verein.
    const vereinVon = (t: TeamDaten) => t.vereinId || t.clubId || '';
    const erste = teams[0];
    for (const t of teams) {
      if (vereinVon(t) !== vereinVon(erste) || t.disziplinId !== erste.disziplinId || t.saison !== erste.saison) {
        return fehler('Schützen lassen sich nur zwischen Mannschaften desselben Vereins und derselben Disziplin verschieben.', 400);
      }
    }
    const teamVerein = vereinVon(erste);
    if (!auth.isOrga && !auth.clubIds.includes(teamVerein)) return fehler('Diese Mannschaft gehört nicht zu deinem Verein.', 403);

    const saison = await ladeSaison(erste.saison);
    const erlaubt = pruefeMannschaftenAenderbar(saison, auth);
    if (!erlaubt.ok) return fehler(erlaubt.error, erlaubt.status);
    if (!saison) return fehler('Die Saison dieser Mannschaft wurde nicht gefunden.', 400);

    const neu = berechneVerschiebung(von ? (von.schuetzenIds || []) : null, nach ? (nach.schuetzenIds || []) : null, schuetzeId);
    if (neu.fehler) return fehler(neu.fehler, 409);

    let warnungen: string[] = [];
    if (nach && nachId && neu.nach) {
      // Das Ziel ist die einzige Mannschaft, in die ein Schütze neu aufgenommen wird: Regeln prüfen.
      const pruefung = await pruefeSchuetzenListe({
        saison,
        team: { id: nachId, vereinId: teamVerein, disziplinId: nach.disziplinId || '', schuetzenIds: nach.schuetzenIds || [] },
        neueIds: neu.nach,
        istOrga: auth.isOrga,
        maxSchuetzen: MANNSCHAFT_MAX_BEIM_VERSCHIEBEN,
        ignoriereMannschaften: vonId ? [vonId] : [],
      });
      if (!pruefung.ok) return fehler(pruefung.error, pruefung.status);
      warnungen = pruefung.warnungen;
    }

    // Von Hand geändert: beide Mannschaften werden fest (wie beim Bearbeiten).
    const jetzt = new Date();
    const aenderung = (ids: string[]) => ({ schuetzenIds: ids, fixiert: true, manuellGeaendert: true, updatedAt: jetzt });
    // Nur schreiben, wenn beide Mannschaften seit dem Lesen unverändert sind. Sonst könnte ein gleichzeitiges
    // Verschieben (zweites Gerät) überschrieben werden und ein Schütze verloren gehen.
    const batch = adminDb.batch();
    if (vonRef && neu.von) batch.update(vonRef, aenderung(neu.von), { lastUpdateTime: vonSnap!.updateTime! });
    if (nachRef && neu.nach) batch.update(nachRef, aenderung(neu.nach), { lastUpdateTime: nachSnap!.updateTime! });
    try {
      await batch.commit();
    } catch (e: any) {
      if (e?.code === 9 || e?.code === 'failed-precondition' || /FAILED_PRECONDITION/i.test(String(e?.message))) {
        return fehler('Die Mannschaft wurde gerade von jemand anderem geändert. Bitte lade die Seite neu und verschiebe noch einmal.', 409);
      }
      throw e;
    }

    return NextResponse.json({ success: true, von: neu.von, nach: neu.nach, warnungen });
  } catch (error) {
    if (error instanceof KmSaisonFehler) return fehler(error.message, 400);
    logError('Fehler beim Verschieben eines Schützen:', error);
    return fehler(getErrorMessage(error), 500);
  }
}
