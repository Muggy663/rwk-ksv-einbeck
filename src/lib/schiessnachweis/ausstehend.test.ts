import { describe, it, expect, beforeEach } from 'vitest';
import { ladeAusstehende, merkeAusstehend, entferneAusstehend, fuerAblage, ausAblage } from './ausstehend';

class SpeicherAttrappe {
  private daten = new Map<string, string>();
  getItem(k: string) { return this.daten.has(k) ? this.daten.get(k)! : null; }
  setItem(k: string, v: string) { this.daten.set(k, v); }
  removeItem(k: string) { this.daten.delete(k); }
}

describe('Schießnachweis-Postausgang', () => {
  let s: SpeicherAttrappe;
  beforeEach(() => { s = new SpeicherAttrappe(); });

  it('sichert je Nutzer und entfernt nach Übertragung', () => {
    expect(merkeAusstehend('u1', 'a', 'neu', { ergebnis: 380, datum: new Date('2026-12-11T00:00:00Z') }, s)).toBe(true);
    expect(ladeAusstehende('u1', s)).toHaveLength(1);
    expect(ladeAusstehende('u2', s)).toEqual([]);
    entferneAusstehend('u1', 'a', s);
    expect(ladeAusstehende('u1', s)).toEqual([]);
  });

  it('Datum übersteht die Ablage als Text', () => {
    merkeAusstehend('u1', 'a', 'neu', { datum: new Date('2026-12-11T00:00:00Z'), createdAt: new Date('2026-12-11T10:00:00Z') }, s);
    const zurueck = ausAblage(ladeAusstehende('u1', s)[0].daten);
    expect(zurueck.datum).toBeInstanceOf(Date);
    expect((zurueck.datum as Date).toISOString()).toBe('2026-12-11T00:00:00.000Z');
    expect(fuerAblage({ x: 1 })).toEqual({ x: 1 });
  });

  it('Änderung an einem noch nicht übertragenen neuen Eintrag wird zusammengeführt und bleibt "neu"', () => {
    merkeAusstehend('u1', 'a', 'neu', { ergebnis: 380, notizen: 'alt' }, s);
    merkeAusstehend('u1', 'a', 'aenderung', { notizen: 'neu' }, s);
    const liste = ladeAusstehende('u1', s);
    expect(liste).toHaveLength(1);
    expect(liste[0].art).toBe('neu');
    expect(liste[0].daten).toEqual({ ergebnis: 380, notizen: 'neu' });
  });

  it('Entfernen nach Übertragung lässt eine zwischenzeitliche Änderung stehen', () => {
    merkeAusstehend('u1', 'a', 'neu', { ergebnis: 380 }, s, 1000);
    const stand = ladeAusstehende('u1', s)[0].gesichertAm;
    merkeAusstehend('u1', 'a', 'aenderung', { notizen: 'später' }, s, 2000);
    entferneAusstehend('u1', 'a', s, stand);
    expect(ladeAusstehende('u1', s)).toHaveLength(1);
    entferneAusstehend('u1', 'a', s, 2000);
    expect(ladeAusstehende('u1', s)).toEqual([]);
  });

  it('kaputter Speicherinhalt führt nicht zum Absturz', () => {
    s.setItem('rwk:schiessnachweis-ausstehend:u1', '{kaputt');
    expect(ladeAusstehende('u1', s)).toEqual([]);
  });
});
