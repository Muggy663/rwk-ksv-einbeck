// src/lib/utils/rate-limit.ts
// Einfaches Rate-Limit im Speicher (pro Server-Instanz, Fixed-Window-Sliding-Liste).
// Schützt vor Missbrauch einzelner Routen; bei mehreren Instanzen gilt das Limit je Instanz.

// Pro Schlüssel wird das eigene Zeitfenster gemerkt, damit das Aufräumen nicht mit dem
// (evtl. kürzeren) Fenster eines anderen Schlüssels fremde Einträge löscht.
const buckets = new Map<string, { windowMs: number; list: number[] }>();
let lastSweep = 0;

export interface RateLimitResult {
  ok: boolean;
  /** Sekunden bis zum nächsten erlaubten Aufruf (nur bei ok=false) */
  retryAfterSec: number;
}

export function checkRateLimit(key: string, limit: number, windowMs: number, now: number = Date.now()): RateLimitResult {
  // Gelegentlich alte Einträge entfernen, damit der Speicher nicht wächst.
  if (now - lastSweep > 60_000) {
    lastSweep = now;
    buckets.forEach((eintrag, k) => {
      const fresh = eintrag.list.filter((t) => now - t < eintrag.windowMs);
      if (fresh.length === 0) buckets.delete(k);
      else buckets.set(k, { windowMs: eintrag.windowMs, list: fresh });
    });
  }
  const list = (buckets.get(key)?.list ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    buckets.set(key, { windowMs, list });
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - list[0])) / 1000)) };
  }
  list.push(now);
  buckets.set(key, { windowMs, list });
  return { ok: true, retryAfterSec: 0 };
}

/** Nur für Tests. */
export function resetRateLimits(): void {
  buckets.clear();
  lastSweep = 0;
}

/** Client-IP aus den üblichen Proxy-Headern (erster Eintrag von x-forwarded-for). */
export function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim() || 'unknown';
  return request.headers.get('x-real-ip') || 'unknown';
}

/** Fertige 429-Antwort. */
export function tooManyRequests(retryAfterSec: number, message = 'Zu viele Anfragen. Bitte später erneut versuchen.'): Response {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status: 429,
    headers: { 'Content-Type': 'application/json', 'Retry-After': String(retryAfterSec) },
  });
}
