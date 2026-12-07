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

/** Baut den Login-Link mit Rückkehr-Seite. */
export function loginUrlMitRueckkehr(zielPfad: string): string {
  const sicher = sicherenRedirectPfad(zielPfad);
  return sicher ? `/login?redirect=${encodeURIComponent(sicher)}` : '/login';
}
