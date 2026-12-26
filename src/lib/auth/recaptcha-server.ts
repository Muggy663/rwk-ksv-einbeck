// src/lib/auth/recaptcha-server.ts
// Prüft ein reCAPTCHA-v2-Token serverseitig bei Google. Nur auf dem Server verwenden.
// Fehlende Tokens, der Platzhalter 'bypass' und Tokens von fremden Domains werden abgelehnt.
import { logError } from '@/lib/utils/secure-logger';

/** Domains, auf denen die App läuft und das Captcha gültig sein darf. */
export const ERLAUBTE_CAPTCHA_HOSTS = ['rwk-einbeck.de', 'www.rwk-einbeck.de', 'localhost'];

export type RecaptchaErgebnis = { ok: true } | { ok: false; grund: 'fehlt' | 'ungueltig' | 'domain' | 'konfiguration' | 'netzwerk' };

export async function pruefeRecaptcha(
  token: unknown,
  opts: { secret?: string; erlaubteHosts?: string[]; fetchFn?: typeof fetch } = {}
): Promise<RecaptchaErgebnis> {
  if (typeof token !== 'string' || token.length < 20 || token === 'bypass') return { ok: false, grund: 'fehlt' };
  const secret = opts.secret ?? process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    logError('RECAPTCHA_SECRET_KEY fehlt, Registrierung kann nicht geprüft werden.');
    return { ok: false, grund: 'konfiguration' };
  }
  try {
    const antwort = await (opts.fetchFn ?? fetch)('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }).toString(),
    });
    const daten = await antwort.json();
    if (!daten?.success) {
      const codes: string[] = Array.isArray(daten?.['error-codes']) ? daten['error-codes'] : [];
      // Falsches oder fehlendes Secret ist ein Einrichtungsfehler auf unserer Seite, kein ungültiges Nutzer-Token.
      if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) {
        logError('reCAPTCHA-Secret wird von Google abgelehnt (passt es zum Site-Key?).');
        return { ok: false, grund: 'konfiguration' };
      }
      return { ok: false, grund: 'ungueltig' };
    }
    // Optional: zusätzliche Hosts (kommagetrennt), z. B. für Tests mit Googles öffentlichen Test-Schlüsseln.
    const zusaetzlich = (process.env.RECAPTCHA_ERLAUBTE_HOSTS || '').split(',').map(h => h.trim()).filter(Boolean);
    const hosts = opts.erlaubteHosts ?? [...ERLAUBTE_CAPTCHA_HOSTS, ...zusaetzlich];
    if (typeof daten.hostname === 'string' && !hosts.includes(daten.hostname) && !daten.hostname.endsWith('.vercel.app')) {
      return { ok: false, grund: 'domain' };
    }
    return { ok: true };
  } catch (error) {
    logError('reCAPTCHA-Prüfung nicht erreichbar:', error);
    return { ok: false, grund: 'netzwerk' };
  }
}
