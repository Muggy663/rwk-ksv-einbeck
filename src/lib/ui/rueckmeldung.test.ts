import { describe, it, expect } from 'vitest';
import { erfolg, fehler, info, grundAus, anzahlText } from './rueckmeldung';

describe('Rückmeldungen', () => {
  it('Erfolg hat einen Haken und die Beschreibung', () => {
    expect(erfolg('Gespeichert', 'Max Muster ist gespeichert.')).toEqual({ title: '✅ Gespeichert', description: 'Max Muster ist gespeichert.' });
    expect(erfolg('Gelöscht').description).toBeUndefined();
  });
  it('Fehler ist rot und bleibt länger, Grund und Hinweis werden verbunden', () => {
    const f = fehler('Nicht gespeichert', 'Keine Verbindung.', 'Bitte versuche es gleich noch einmal.');
    expect(f.variant).toBe('destructive');
    expect(f.duration).toBeGreaterThan(5000);
    expect(f.description).toBe('Keine Verbindung. Bitte versuche es gleich noch einmal.');
    expect(fehler('Fehler').description).toBeUndefined();
  });
  it('Info ist neutral', () => {
    expect(info('Hinweis', 'Text').variant).toBeUndefined();
  });
  it('grundAus liest Strings, Server-Antworten und Fehler', () => {
    expect(grundAus('Kein Zugriff.')).toBe('Kein Zugriff.');
    expect(grundAus({ error: 'Meldeschluss vorbei.' })).toBe('Meldeschluss vorbei.');
    expect(grundAus(new Error('Netzwerkfehler'))).toBe('Netzwerkfehler');
    expect(grundAus(null)).toBe('Unbekannter Fehler.');
    expect(grundAus(undefined, 'Das hat nicht geklappt.')).toBe('Das hat nicht geklappt.');
  });
  it('anzahlText', () => {
    expect(anzahlText(1, 'Mitglied', 'Mitglieder')).toBe('1 Mitglied');
    expect(anzahlText(3, 'Mitglied', 'Mitglieder')).toBe('3 Mitglieder');
    expect(anzahlText(0, 'Mitglied', 'Mitglieder')).toBe('0 Mitglieder');
  });
});
