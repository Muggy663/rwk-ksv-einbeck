// src/lib/utils/verbindung.ts
// Hilfen für schwache Verbindungen. navigator.onLine ist auf iOS unzuverlässig, deshalb können
// Seiten bei Ladefehlern ein globales Ereignis auslösen, auf das der Offline-Indikator hört.

export const VERBINDUNGSPROBLEM_EREIGNIS = 'rwk:verbindungsproblem';

/** Fehlercodes, die eindeutig NICHT auf die Verbindung zurückgehen (Rechte, fehlendes Dokument ...). */
const KEIN_VERBINDUNGSFEHLER = new Set([
  'permission-denied',
  'unauthenticated',
  'invalid-argument',
  'failed-precondition',
  'not-found',
  'already-exists',
  'unimplemented',
]);

/** Ist der Fehler ein Dokument-/Collection-nicht-gefunden-Fehler? (Nur dieser darf als "gibt es nicht" gelten.) */
export function istNichtGefunden(fehler: unknown): boolean {
  const code = (fehler as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code.replace(/^firestore\//, '') === 'not-found';
}

/** Sieht der Fehler nach Netz-/Zeitlimit-/Serverproblem aus? Unbekannte Fehler zählen als ja. */
export function istVerbindungsfehler(fehler: unknown): boolean {
  const code = (fehler as { code?: unknown } | null)?.code;
  if (typeof code === 'string') return !KEIN_VERBINDUNGSFEHLER.has(code.replace(/^firestore\//, ''));
  return true;
}

/** Kurze, verständliche deutsche Meldung zu einem Fehler. */
export function fehlerText(fehler: unknown): string {
  if (!istVerbindungsfehler(fehler)) {
    const code = (fehler as { code?: string }).code ?? '';
    if (/permission-denied|unauthenticated/.test(code)) return 'Keine Berechtigung für diese Daten.';
    return 'Die Daten konnten nicht abgerufen werden.';
  }
  return 'Keine stabile Verbindung zum Server.';
}

/** Löst das globale Ereignis aus (nur im Browser). */
export function meldeVerbindungsproblem(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(VERBINDUNGSPROBLEM_EREIGNIS));
}

/** Meldet ein Verbindungsproblem, wenn der Fehler danach aussieht, und gibt die Fehlermeldung zurück. */
export function behandleLadefehler(fehler: unknown): string {
  if (istVerbindungsfehler(fehler)) meldeVerbindungsproblem();
  return fehlerText(fehler);
}

/** fetch mit Zeitlimit (Standard 15 s). Wirft bei Zeitüberschreitung, Netzfehler und HTTP-Fehlern. */
export async function fetchMitZeitlimit(url: string, optionen: RequestInit = {}, ms = 15000): Promise<Response> {
  const antwort = await fetch(url, { ...optionen, signal: optionen.signal ?? AbortSignal.timeout(ms) });
  if (!antwort.ok) throw Object.assign(new Error(`HTTP ${antwort.status}`), { code: `http-${antwort.status}` });
  return antwort;
}
