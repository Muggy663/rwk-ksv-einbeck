import { describe, it, expect } from 'vitest';
import { neueSchritte, setzeSchritt, anzahlFertig, SCHRITTE } from './lade-schritte';

describe('lade-schritte', () => {
  it('startet mit allen Schritten im Zustand "wartet"', () => {
    const s = neueSchritte();
    expect(s).toHaveLength(SCHRITTE.length);
    expect(s.every(x => x.status === 'wartet')).toBe(true);
    expect(anzahlFertig(s)).toBe(0);
  });
  it('setzt nur den gewünschten Schritt und lässt die Eingabe unverändert', () => {
    const s = neueSchritte();
    const n = setzeSchritt(s, 'ergebnisse', 'wiederholt', 2, 3);
    expect(n.find(x => x.key === 'ergebnisse')).toMatchObject({ status: 'wiederholt', versuch: 2, versucheGesamt: 3 });
    expect(n.filter(x => x.status !== 'wartet')).toHaveLength(1);
    expect(s.every(x => x.status === 'wartet')).toBe(true);
  });
  it('zählt fertige Schritte', () => {
    let s = neueSchritte();
    s = setzeSchritt(s, 'saisons', 'fertig');
    s = setzeSchritt(s, 'ligen', 'fertig');
    s = setzeSchritt(s, 'teams', 'laedt');
    expect(anzahlFertig(s)).toBe(2);
  });
});
