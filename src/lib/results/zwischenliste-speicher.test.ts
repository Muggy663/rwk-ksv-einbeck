import { describe, it, expect, beforeEach } from 'vitest';
import { speichereZwischenliste, ladeZwischenliste, loescheZwischenliste, archiviereZwischenliste, ladeArchivierteZwischenliste, loescheArchivierteZwischenliste, archivAlsText } from './zwischenliste-speicher';

class SpeicherAttrappe {
  private daten = new Map<string, string>();
  getItem(k: string) { return this.daten.has(k) ? this.daten.get(k)! : null; }
  setItem(k: string, v: string) { this.daten.set(k, v); }
  removeItem(k: string) { this.daten.delete(k); }
}

const eintrag = (id: string) => ({ tempId: id, shooterId: 's' + id, durchgang: 1, totalRinge: 280 } as any);

describe('zwischenliste-speicher', () => {
  let speicher: SpeicherAttrappe;
  beforeEach(() => { speicher = new SpeicherAttrappe(); });

  it('speichert und lädt die Zwischenliste je Nutzer', () => {
    speichereZwischenliste('u1', [eintrag('1'), eintrag('2')], speicher);
    expect(ladeZwischenliste('u1', speicher)).toHaveLength(2);
    expect(ladeZwischenliste('u2', speicher)).toEqual([]);
  });

  it('Archiv: neue Eingaben überschreiben die alte Sicherung nicht, mehrfaches Archivieren ergänzt', () => {
    speichereZwischenliste('u1', [eintrag('1')], speicher);
    archiviereZwischenliste('u1', speicher);
    expect(ladeZwischenliste('u1', speicher)).toEqual([]);
    speichereZwischenliste('u1', [eintrag('2')], speicher);
    expect(ladeArchivierteZwischenliste('u1', speicher)).toHaveLength(1);
    archiviereZwischenliste('u1', speicher);
    expect(ladeArchivierteZwischenliste('u1', speicher).map(e => e.tempId)).toEqual(['1', '2']);
  });

  it('Archiv als Text und löschen', () => {
    speichereZwischenliste('u1', [{ ...eintrag('1'), seasonName: 'RWK 2025', leagueName: 'Kreisliga', teamName: 'SV A I', shooterName: 'Max' }], speicher);
    archiviereZwischenliste('u1', speicher);
    const text = archivAlsText(ladeArchivierteZwischenliste('u1', speicher));
    expect(text).toContain('RWK 2025 | Kreisliga | SV A I | Max | DG 1 | 280 Ringe');
    expect(text).toContain('Anzahl: 1');
    loescheArchivierteZwischenliste('u1', speicher);
    expect(ladeArchivierteZwischenliste('u1', speicher)).toEqual([]);
  });

  it('leere Liste entfernt den Eintrag', () => {
    speichereZwischenliste('u1', [eintrag('1')], speicher);
    speichereZwischenliste('u1', [], speicher);
    expect(ladeZwischenliste('u1', speicher)).toEqual([]);
  });

  it('verwirft veraltete Daten (älter als 24 Stunden)', () => {
    speichereZwischenliste('u1', [eintrag('1')], speicher, 1000);
    expect(ladeZwischenliste('u1', speicher, 1000 + 25 * 3600 * 1000)).toEqual([]);
    expect(ladeZwischenliste('u1', speicher, 1000 + 23 * 3600 * 1000)).toHaveLength(1);
  });

  it('ist robust gegen kaputte Daten und fehlenden Speicher', () => {
    speicher.setItem('rwk:zwischenliste:u1', '{kaputt');
    expect(ladeZwischenliste('u1', speicher)).toEqual([]);
    expect(ladeZwischenliste('u1', null)).toEqual([]);
    expect(() => speichereZwischenliste('u1', [eintrag('1')], null)).not.toThrow();
    loescheZwischenliste('u1', speicher);
    expect(ladeZwischenliste('u1', speicher)).toEqual([]);
  });
});
