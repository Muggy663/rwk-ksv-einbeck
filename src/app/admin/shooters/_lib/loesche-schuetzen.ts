// Löschen von Schützen über die Admin-API (Firestore-Rules verbieten delete auf "shooters" im Client).
// Danach werden die Mannschaften per arrayRemove bereinigt (Blöcke zu höchstens 400).
import { collection, doc, writeBatch, arrayRemove } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { authFetch } from '@/lib/auth/authFetch';
import { inBloecke } from '@/lib/utils/batch-chunks';
import { ermittleTeamBereinigung, type DeleteShooterRef, type DeleteTeamRef } from '@/lib/utils/shooter-delete-plan';

export interface LoeschErgebnis {
  geloescht: string[];
  fehler: { id: string; message: string }[];
  /** Meldung, falls Schützen gelöscht wurden, die Mannschaften aber nicht bereinigt werden konnten */
  teamFehler: string | null;
}

async function loescheEinen(id: string): Promise<void> {
  const res = await authFetch(`/api/shooters/${encodeURIComponent(id)}`, { method: 'DELETE' });
  let body: { success?: boolean; error?: string } | null = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok || !body?.success) {
    throw new Error(body?.error || `Löschen fehlgeschlagen (HTTP ${res.status})`);
  }
}

export async function loescheSchuetzenUeberApi(
  shooters: DeleteShooterRef[],
  teams: DeleteTeamRef[]
): Promise<LoeschErgebnis> {
  const ergebnis: LoeschErgebnis = { geloescht: [], fehler: [], teamFehler: null };

  for (const s of shooters) {
    try {
      await loescheEinen(s.id);
      ergebnis.geloescht.push(s.id);
    } catch (err) {
      ergebnis.fehler.push({ id: s.id, message: err instanceof Error ? err.message : String(err) });
    }
  }

  if (ergebnis.geloescht.length > 0) {
    const bereinigung = Array.from(ermittleTeamBereinigung(ergebnis.geloescht, shooters, teams).entries());
    try {
      for (const block of inBloecke(bereinigung)) {
        const batch = writeBatch(db);
        block.forEach(([teamId, shooterIds]) => {
          batch.update(doc(collection(db, 'rwk_teams'), teamId), { shooterIds: arrayRemove(...shooterIds) });
        });
        await batch.commit();
      }
    } catch (err) {
      ergebnis.teamFehler = `Schützen wurden gelöscht, aber Mannschaften konnten nicht bereinigt werden: ${err instanceof Error ? err.message : String(err)}. Bitte unter Admin → Team-Bereinigung nachholen.`;
    }
  }
  return ergebnis;
}
