import { describe, it, expect, vi } from 'vitest';
import { pruefeRecaptcha } from './recaptcha-server';

const TOKEN = 'x'.repeat(40);
const antwort = (daten: unknown) => (async () => ({ json: async () => daten })) as unknown as typeof fetch;

describe('pruefeRecaptcha', () => {
  it('lehnt fehlende, kurze und "bypass"-Tokens ab, ohne Google zu fragen', async () => {
    const fetchFn = vi.fn();
    for (const t of [undefined, null, '', 'bypass', 'kurz', 123]) {
      expect(await pruefeRecaptcha(t, { secret: 's', fetchFn: fetchFn as unknown as typeof fetch })).toEqual({ ok: false, grund: 'fehlt' });
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('meldet fehlendes Secret als Konfigurationsfehler', async () => {
    const vorher = process.env.RECAPTCHA_SECRET_KEY;
    delete process.env.RECAPTCHA_SECRET_KEY;
    expect(await pruefeRecaptcha(TOKEN, { fetchFn: antwort({ success: true }) })).toEqual({ ok: false, grund: 'konfiguration' });
    if (vorher !== undefined) process.env.RECAPTCHA_SECRET_KEY = vorher;
  });

  it('akzeptiert ein gültiges Token von einer erlaubten Domain', async () => {
    const r = await pruefeRecaptcha(TOKEN, { secret: 's', fetchFn: antwort({ success: true, hostname: 'rwk-einbeck.de' }) });
    expect(r).toEqual({ ok: true });
  });

  it('lehnt ein von Google als ungültig gemeldetes Token ab', async () => {
    const r = await pruefeRecaptcha(TOKEN, { secret: 's', fetchFn: antwort({ success: false, 'error-codes': ['timeout-or-duplicate'] }) });
    expect(r).toEqual({ ok: false, grund: 'ungueltig' });
  });

  it('meldet ein falsches Secret als Konfigurationsfehler, nicht als ungültiges Token', async () => {
    const r = await pruefeRecaptcha(TOKEN, { secret: 's', fetchFn: antwort({ success: false, 'error-codes': ['invalid-input-secret'] }) });
    expect(r).toEqual({ ok: false, grund: 'konfiguration' });
  });

  it('lehnt ein Token von einer fremden Domain ab', async () => {
    const r = await pruefeRecaptcha(TOKEN, { secret: 's', fetchFn: antwort({ success: true, hostname: 'boese.example.com' }) });
    expect(r).toEqual({ ok: false, grund: 'domain' });
  });

  it('meldet Netzwerkfehler, statt durchzulassen', async () => {
    const kaputt = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await pruefeRecaptcha(TOKEN, { secret: 's', fetchFn: kaputt })).toEqual({ ok: false, grund: 'netzwerk' });
  });

  it('schickt Secret und Token URL-kodiert', async () => {
    const fetchFn = vi.fn(async () => ({ json: async () => ({ success: true, hostname: 'localhost' }) }));
    await pruefeRecaptcha(`${TOKEN}&secret=boese`, { secret: 'geheim', fetchFn: fetchFn as unknown as typeof fetch });
    const body = String((fetchFn.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body).toContain('secret=geheim');
    expect(body).toContain('%26secret%3Dboese');
  });
});
