import { describe, it, expect, beforeEach } from 'vitest';
import { checkRateLimit, resetRateLimits, getClientIp } from '../rate-limit';

describe('rate-limit', () => {
  beforeEach(() => resetRateLimits());

  it('erlaubt bis zum Limit und blockiert danach', () => {
    const t = 1_000_000;
    expect(checkRateLimit('k', 2, 1000, t).ok).toBe(true);
    expect(checkRateLimit('k', 2, 1000, t + 1).ok).toBe(true);
    const r = checkRateLimit('k', 2, 1000, t + 2);
    expect(r.ok).toBe(false);
    expect(r.retryAfterSec).toBeGreaterThan(0);
  });

  it('gibt nach Ablauf des Fensters wieder frei', () => {
    const t = 5_000_000;
    checkRateLimit('k', 1, 1000, t);
    expect(checkRateLimit('k', 1, 1000, t + 500).ok).toBe(false);
    expect(checkRateLimit('k', 1, 1000, t + 1500).ok).toBe(true);
  });

  it('trennt Schlüssel', () => {
    const t = 9_000_000;
    checkRateLimit('a', 1, 1000, t);
    expect(checkRateLimit('b', 1, 1000, t).ok).toBe(true);
  });

  it('liest die IP aus x-forwarded-for', () => {
    const req = new Request('http://x', { headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' } });
    expect(getClientIp(req)).toBe('1.2.3.4');
    expect(getClientIp(new Request('http://x'))).toBe('unknown');
  });
});
