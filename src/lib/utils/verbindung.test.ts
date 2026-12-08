import { describe, it, expect } from 'vitest';
import { istNichtGefunden, istVerbindungsfehler, fehlerText } from './verbindung';

describe('verbindung', () => {
  it('erkennt not-found nur bei diesem Code', () => {
    expect(istNichtGefunden({ code: 'not-found' })).toBe(true);
    expect(istNichtGefunden({ code: 'firestore/not-found' })).toBe(true);
    expect(istNichtGefunden({ code: 'unavailable' })).toBe(false);
    expect(istNichtGefunden(new Error('x'))).toBe(false);
  });
  it('behandelt Netz-, Zeitlimit- und unbekannte Fehler als Verbindungsfehler', () => {
    expect(istVerbindungsfehler({ code: 'unavailable' })).toBe(true);
    expect(istVerbindungsfehler({ code: 'timeout' })).toBe(true);
    expect(istVerbindungsfehler(new Error('Failed to get document'))).toBe(true);
    expect(istVerbindungsfehler({ code: 'permission-denied' })).toBe(false);
  });
  it('liefert verständliche Texte', () => {
    expect(fehlerText({ code: 'permission-denied' })).toMatch(/Berechtigung/);
    expect(fehlerText({ code: 'unavailable' })).toMatch(/Verbindung/);
  });
});
