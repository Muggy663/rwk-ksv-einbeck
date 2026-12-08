// Gemeinsame Logik zum Absenden mehrerer KM-Meldungen (km/meldungen und km-orga/meldungen).
// Jede Meldung bekommt ein eigenes Ergebnis, damit nichts still verschluckt wird.

export interface MeldungsEintrag {
  schuetzeId: string;
  disziplinId: string;
  [key: string]: unknown;
}

export type SendeStatus = 'ok' | 'duplikat' | 'rechte' | 'fehler';

export interface SendeErgebnis<T extends MeldungsEintrag = MeldungsEintrag> {
  eintrag: T;
  status: SendeStatus;
  /** Verständlicher Grund bei allem außer 'ok'. */
  grund?: string;
}

export const MAX_PARALLEL_MELDUNGEN = 3;

export function meldungsSchluessel(e: { schuetzeId: string; disziplinId: string }): string {
  return `${e.schuetzeId}__${e.disziplinId}`;
}

/** Entfernt doppelte Einträge (gleicher Schütze + gleiche Disziplin), die erste Fundstelle bleibt. */
export function entferneDuplikate<T extends { schuetzeId: string; disziplinId: string }>(liste: T[]): { eindeutig: T[]; entfernt: number } {
  const gesehen = new Set<string>();
  const eindeutig: T[] = [];
  for (const e of liste) {
    const k = meldungsSchluessel(e);
    if (gesehen.has(k)) continue;
    gesehen.add(k);
    eindeutig.push(e);
  }
  return { eindeutig, entfernt: liste.length - eindeutig.length };
}

/** Ordnet eine API-Antwort einem Status zu. */
export function klassifiziereAntwort(status: number, body: { success?: boolean; error?: string; duplicate?: boolean } | null | undefined): { status: SendeStatus; grund?: string } {
  if (status >= 200 && status < 300 && body?.success !== false) return { status: 'ok' };
  if (status === 409) return { status: 'duplikat', grund: body?.error || 'Bereits gemeldet' };
  if (status === 401 || status === 403) {
    return { status: 'rechte', grund: body?.error || 'Keine Berechtigung (Verein, Rolle oder Meldeschluss)' };
  }
  if (status === 422) return { status: 'fehler', grund: body?.error || 'Daten unvollständig oder nicht zulässig' };
  return { status: 'fehler', grund: body?.error || `Serverfehler (Status ${status})` };
}

/**
 * Sendet die Einträge mit höchstens `maxParallel` gleichzeitigen Aufrufen.
 * `sende` liefert Status und Antwortkörper; Ausnahmen (Netz, Zeitlimit) werden zu 'fehler'.
 * Die Reihenfolge der Ergebnisse entspricht der Reihenfolge der Eingabe.
 */
export async function sendeMitBegrenzung<T extends MeldungsEintrag>(
  eintraege: T[],
  sende: (eintrag: T) => Promise<{ status: number; body: any }>,
  maxParallel: number = MAX_PARALLEL_MELDUNGEN
): Promise<SendeErgebnis<T>[]> {
  const ergebnisse: SendeErgebnis<T>[] = new Array(eintraege.length);
  let naechster = 0;
  const arbeiter = async () => {
    while (true) {
      const i = naechster++;
      if (i >= eintraege.length) return;
      const eintrag = eintraege[i];
      try {
        const antwort = await sende(eintrag);
        const k = klassifiziereAntwort(antwort.status, antwort.body);
        ergebnisse[i] = { eintrag, status: k.status, grund: k.grund };
      } catch (e) {
        ergebnisse[i] = { eintrag, status: 'fehler', grund: e instanceof Error ? e.message : 'Netzwerkfehler' };
      }
    }
  };
  const anzahl = Math.max(1, Math.min(maxParallel, eintraege.length));
  await Promise.all(Array.from({ length: anzahl }, arbeiter));
  return ergebnisse;
}

/** Entfernt aus der Liste genau die Einträge, die erfolgreich gespeichert wurden. */
export function entferneErfolgreiche<T extends { schuetzeId: string; disziplinId: string }>(liste: T[], ergebnisse: SendeErgebnis[]): T[] {
  const ok = new Set(ergebnisse.filter((r) => r.status === 'ok').map((r) => meldungsSchluessel(r.eintrag)));
  return liste.filter((e) => !ok.has(meldungsSchluessel(e)));
}
