// src/lib/km/meldung-loeschen.ts
// Browser-Hilfe für das Löschen einer KM-Meldung. Steht der Schütze noch in einer Mannschaft,
// antwortet der Server mit 409 / IN_MANNSCHAFT. Dann fragt die Oberfläche nach und wiederholt
// die Anfrage mit ?ausMannschaftEntfernen=1.
import { fehlertextAusAntwort } from './api-fehler';

export type LoeschErgebnis =
  | { art: 'geloescht' }
  | { art: 'in-mannschaft'; teams: Array<{ id: string; name: string }> }
  | { art: 'fehler'; text: string };

type Abruf = (url: string, init?: RequestInit) => Promise<Response>;

export async function loescheMeldung(
  abruf: Abruf,
  meldungId: string,
  ausMannschaftEntfernen = false
): Promise<LoeschErgebnis> {
  const url = `/api/km/meldungen/${encodeURIComponent(meldungId)}${ausMannschaftEntfernen ? '?ausMannschaftEntfernen=1' : ''}`;
  const res = await abruf(url, { method: 'DELETE' });
  if (res.ok) return { art: 'geloescht' };
  if (res.status === 409) {
    try {
      const body = await res.clone().json();
      if (body && body.code === 'IN_MANNSCHAFT') {
        const teams = Array.isArray(body.teams)
          ? body.teams.map((t: any) => ({ id: String(t?.id ?? ''), name: String(t?.name ?? 'Mannschaft') }))
          : [];
        return { art: 'in-mannschaft', teams };
      }
    } catch {
      // keine JSON-Antwort: wie ein normaler Fehler behandeln
    }
  }
  return { art: 'fehler', text: await fehlertextAusAntwort(res) };
}

/** Text für den Bestätigungsdialog. */
export function loeschenMitMannschaftText(schuetzeName: string, teams: Array<{ name: string }>): string {
  const namen = teams.map((t) => t.name).filter(Boolean);
  const ort =
    namen.length <= 1 ? `in der Mannschaft ${namen[0] ?? ''}`.trim() : `in den Mannschaften ${namen.join(', ')}`;
  return `${schuetzeName} steht noch ${ort}. Meldung löschen und aus der Mannschaft entfernen?`;
}
