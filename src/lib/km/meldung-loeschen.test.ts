import { describe, it, expect, vi } from 'vitest';
import { loescheMeldung, loeschenMitMannschaftText } from './meldung-loeschen';

const antwort = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('loescheMeldung', () => {
  it('meldet Erfolg', async () => {
    const abruf = vi.fn().mockResolvedValue(antwort(200, { success: true }));
    expect(await loescheMeldung(abruf, 'abc')).toEqual({ art: 'geloescht' });
    expect(abruf).toHaveBeenCalledWith('/api/km/meldungen/abc', { method: 'DELETE' });
  });

  it('erkennt 409 IN_MANNSCHAFT und liefert die Teams', async () => {
    const abruf = vi
      .fn()
      .mockResolvedValue(antwort(409, { success: false, code: 'IN_MANNSCHAFT', teams: [{ id: 't1', name: 'Team A' }], error: 'x' }));
    expect(await loescheMeldung(abruf, 'abc')).toEqual({ art: 'in-mannschaft', teams: [{ id: 't1', name: 'Team A' }] });
  });

  it('wiederholt mit ausMannschaftEntfernen=1', async () => {
    const abruf = vi.fn().mockResolvedValue(antwort(200, { success: true }));
    await loescheMeldung(abruf, 'abc', true);
    expect(abruf).toHaveBeenCalledWith('/api/km/meldungen/abc?ausMannschaftEntfernen=1', { method: 'DELETE' });
  });

  it('zeigt bei anderen Fehlern den Grund aus der Antwort', async () => {
    const abruf = vi.fn().mockResolvedValue(antwort(403, { success: false, error: 'Der Meldeschluss ist abgelaufen.' }));
    expect(await loescheMeldung(abruf, 'abc')).toEqual({ art: 'fehler', text: 'Der Meldeschluss ist abgelaufen.' });
  });

  it('ein anderer 409 ohne IN_MANNSCHAFT ist ein normaler Fehler', async () => {
    const abruf = vi.fn().mockResolvedValue(antwort(409, { success: false, error: 'Schon vorhanden' }));
    expect(await loescheMeldung(abruf, 'abc')).toEqual({ art: 'fehler', text: 'Schon vorhanden' });
  });
});

describe('loeschenMitMannschaftText', () => {
  it('nennt Name und Mannschaft', () => {
    expect(loeschenMitMannschaftText('Anna Beispiel', [{ name: 'Einbeck 1' }])).toBe(
      'Anna Beispiel steht noch in der Mannschaft Einbeck 1. Meldung löschen und aus der Mannschaft entfernen?'
    );
  });
  it('nennt mehrere Mannschaften', () => {
    expect(loeschenMitMannschaftText('Anna', [{ name: 'A' }, { name: 'B' }])).toContain('in den Mannschaften A, B');
  });
});
