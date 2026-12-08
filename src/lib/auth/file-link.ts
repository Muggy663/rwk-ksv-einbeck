// src/lib/auth/file-link.ts
// Kurzlebige, signierte Links für eingeschränkte Dateien. Der Browser kann bei normalen
// Links/Downloads keinen Authorization-Header senden; der angemeldete Client holt sich daher
// vorher einen Link (gültig 5 Minuten), der nur für genau diese Datei gilt.
import { createHmac, timingSafeEqual } from 'crypto';

function secret(): string {
  const s = process.env.FILE_LINK_SECRET || process.env.FIREBASE_PRIVATE_KEY || process.env.CRON_SECRET || '';
  if (!s) throw new Error('Kein Signatur-Schlüssel konfiguriert');
  return s;
}

function sign(fileId: string, exp: number): string {
  return createHmac('sha256', secret()).update(`${fileId}.${exp}`).digest('hex');
}

export function createFileLink(fileId: string, ttlSec = 300, now: number = Date.now()): { exp: number; sig: string } {
  const exp = Math.floor(now / 1000) + ttlSec;
  return { exp, sig: sign(fileId, exp) };
}

export function verifyFileLink(fileId: string, exp: unknown, sig: unknown, now: number = Date.now()): boolean {
  try {
    const expNum = Number(exp);
    if (!Number.isFinite(expNum) || typeof sig !== 'string' || !/^[0-9a-f]{64}$/.test(sig)) return false;
    if (expNum < Math.floor(now / 1000)) return false;
    const expected = Buffer.from(sign(fileId, expNum), 'hex');
    const given = Buffer.from(sig, 'hex');
    return expected.length === given.length && timingSafeEqual(expected, given);
  } catch {
    return false;
  }
}
