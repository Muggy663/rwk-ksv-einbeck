import { describe, it, expect } from 'vitest';
import { fehlertextAusAntwort, fehlertextFuerStatus } from './api-fehler';

describe('api-fehler', () => {
  it('nutzt das error-Feld der Antwort', async () => {
    const res = new Response(JSON.stringify({ success: false, error: 'Meldeschluss abgelaufen' }), { status: 403 });
    expect(await fehlertextAusAntwort(res)).toBe('Meldeschluss abgelaufen');
  });
  it('fällt bei Nicht-JSON auf den Statustext zurück', async () => {
    const res = new Response('Method Not Allowed', { status: 405 });
    expect(await fehlertextAusAntwort(res)).toBe(fehlertextFuerStatus(405));
  });
  it('liefert für 5xx einen Serverfehler-Text', () => {
    expect(fehlertextFuerStatus(500)).toContain('Serverfehler');
  });
});
