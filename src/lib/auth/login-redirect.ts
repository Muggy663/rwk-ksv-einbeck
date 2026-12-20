// src/lib/auth/login-redirect.ts
// Weiterleitung nach dem Login ("?redirect=/km/meldungen").
// Es sind nur Pfade innerhalb der eigenen Seite erlaubt, damit der Login-Link nicht
// auf fremde Seiten umleiten kann (Open Redirect).

/** Gibt den Pfad zurück, wenn er eine interne Seite ist, sonst null. */
export function sicherenRedirectPfad(wert: string | null | undefined): string | null {
  if (!wert) return null;
  const pfad = wert.trim();
  if (!pfad.startsWith('/')) return null;          // nur absolute Pfade der eigenen Seite
  if (pfad.startsWith('//')) return null;          // //fremde-seite.de
  if (pfad.includes('\\')) return null;            // /\fremde-seite.de
  if (/[\u0000-\u001f]/.test(pfad)) return null;   // Steuerzeichen
  if (pfad === '/login' || pfad.startsWith('/login?') || pfad.startsWith('/login/')) return null; // keine Schleife
  return pfad;
}

const ABMELDUNG_KEY = 'rwk:bewusst-abgemeldet';

/**
 * Merkt, dass sich jemand ausdrücklich abgemeldet hat. Dann soll die nächste Anmeldung (auch durch eine
 * andere Person am selben Gerät) NICHT zur zuletzt offenen Seite zurückspringen.
 */
export function bewussteAbmeldungMerken(speicher: Pick<Storage, 'setItem'> | null = holeSpeicher()): void {
  try { speicher?.setItem(ABMELDUNG_KEY, '1'); } catch { /* Speicher gesperrt: egal */ }
}

/** Gilt die Rückkehr-Adresse wegen einer bewussten Abmeldung nicht? Löscht die Markierung beim Lesen NICHT. */
export function warBewusstAbgemeldet(speicher: Pick<Storage, 'getItem'> | null = holeSpeicher()): boolean {
  try { return speicher?.getItem(ABMELDUNG_KEY) === '1'; } catch { return false; }
}

/** Nach erfolgreicher Anmeldung aufrufen. */
export function bewussteAbmeldungVergessen(speicher: Pick<Storage, 'removeItem'> | null = holeSpeicher()): void {
  try { speicher?.removeItem(ABMELDUNG_KEY); } catch { /* egal */ }
}

function holeSpeicher(): Storage | null {
  try { return typeof window !== 'undefined' ? window.sessionStorage : null; } catch { return null; }
}

/** Rückkehr-Adresse aus der Login-URL, außer nach einer bewussten Abmeldung. */
export function rueckkehrAusUrl(suchtext: string, speicher?: Pick<Storage, 'getItem'> | null): string | null {
  if (speicher === undefined ? warBewusstAbgemeldet() : warBewusstAbgemeldet(speicher)) return null;
  return sicherenRedirectPfad(new URLSearchParams(suchtext).get('redirect'));
}

/** Baut den Login-Link mit Rückkehr-Seite. */
export function loginUrlMitRueckkehr(zielPfad: string): string {
  const sicher = sicherenRedirectPfad(zielPfad);
  return sicher ? `/login?redirect=${encodeURIComponent(sicher)}` : '/login';
}
