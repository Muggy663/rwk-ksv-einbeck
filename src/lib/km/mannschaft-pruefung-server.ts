// src/lib/km/mannschaft-pruefung-server.ts
// Nur serverseitig: lädt die Daten für die Regelprüfung (mannschaft-pruefung.ts) und prüft eine Schützenliste.
import { adminDb } from '@/lib/firebase/admin';
import { meldungenCollectionOderFehler, type KmSaison } from './saison';
import { neuHinzugefuegt, pruefeNeueSchuetzen, type PruefSchuetze, type PruefMeldung, type PruefAndereMannschaft } from './mannschaft-pruefung';

export type SchuetzenPruefung =
  | { ok: true; warnungen: string[] }
  | { ok: false; status: number; error: string };

/**
 * Prüft die gewünschte Schützenliste einer Mannschaft. Wirft KmSaisonFehler, wenn die Meldungs-Collection
 * der Saison nicht bestimmt werden kann (Aufrufer antwortet dann mit 400).
 * Sind keine Schützen neu hinzugekommen, wird nichts geladen (Entfernen ist immer erlaubt).
 */
export async function pruefeSchuetzenListe(p: {
  saison: KmSaison & { id: string };
  team: { id?: string; vereinId: string; disziplinId: string; schuetzenIds: string[] };
  neueIds: string[];
  istOrga: boolean;
  maxSchuetzen?: number;
  ignoriereMannschaften?: string[];
}): Promise<SchuetzenPruefung> {
  const hinzu = neuHinzugefuegt(p.team.schuetzenIds, p.neueIds);
  if (hinzu.length === 0) return { ok: true, warnungen: [] };

  const collection = meldungenCollectionOderFehler(p.saison);
  const eindeutig = [...new Set(hinzu)];
  const [disziplinSnap, meldungenSnap, teamsSnap, schuetzenSnaps] = await Promise.all([
    adminDb.collection('km_disziplinen').doc(p.team.disziplinId).get(),
    adminDb.collection(collection).where('saisonId', '==', p.saison.id).where('disziplinId', '==', p.team.disziplinId).get(),
    adminDb.collection('km_mannschaften').where('saison', '==', p.saison.id).get(),
    adminDb.getAll(...eindeutig.map(id => adminDb.collection('shooters').doc(id))),
  ]);

  const spoNummer = disziplinSnap.exists ? ((disziplinSnap.data() as { spoNummer?: string }).spoNummer || undefined) : undefined;
  const schuetzen = schuetzenSnaps.filter(s => s.exists).map(s => ({ id: s.id, ...(s.data() as object) }) as PruefSchuetze);
  const meldungen = meldungenSnap.docs.map(d => d.data() as PruefMeldung);
  const andereMannschaften = teamsSnap.docs.map(d => {
    const t = d.data() as { name?: string; disziplinId: string; schuetzenIds?: string[] };
    return { id: d.id, name: t.name, disziplinId: t.disziplinId, schuetzenIds: t.schuetzenIds } as PruefAndereMannschaft;
  });

  const ergebnis = pruefeNeueSchuetzen({
    team: p.team,
    saisonId: p.saison.id,
    neueIds: p.neueIds,
    istOrga: p.istOrga,
    schuetzen,
    meldungen,
    andereMannschaften,
    spoNummer,
    maxSchuetzen: p.maxSchuetzen,
    ignoriereMannschaften: p.ignoriereMannschaften,
  });
  if (ergebnis.fehler.length > 0) return { ok: false, status: 400, error: ergebnis.fehler.join(' ') };
  return { ok: true, warnungen: ergebnis.warnungen };
}
