import { describe, it, expect } from 'vitest';
import { durchgangsNummern, teamKennzahlen, liniendiagrammDaten , mannschaftsergebnisDurchgang } from './statistik-aufbereitung';

describe('durchgangsNummern', () => {
  it('leitet Durchgänge aus dgN ab, sortiert, ohne Begrenzung auf 5', () => {
    const r = [{ results: { dg1: 1, dg7: 2 } }, { results: { dg2: 3, dg10: 4, foo: 1 } }];
    expect(durchgangsNummern(r)).toEqual([1, 2, 7, 10]);
  });
});

describe('teamKennzahlen', () => {
  it('rechnet über alle Teams, nicht über die gekürzte Liste', () => {
    const teams = Array.from({ length: 12 }, (_, i) => ({ teamName: `T${i}`, averageScore: 100 + i, roundsShot: 5 }));
    const k = teamKennzahlen(teams);
    expect(k.anzahlGewertet).toBe(12);
    expect(k.durchschnitt).toBeCloseTo(105.5);
    expect(k.besteMannschaft).toBe('T11');
  });
  it('ignoriert Teams ohne Ergebnis und liefert null ohne Daten', () => {
    expect(teamKennzahlen([{ teamName: 'A', averageScore: 0, roundsShot: 0 }])).toEqual({
      anzahlGewertet: 0, durchschnitt: null, besteMannschaft: null,
    });
  });
});

describe('liniendiagrammDaten', () => {
  it('behält 0 Ringe und setzt fehlende Durchgänge auf null', () => {
    const { punkte, reihen } = liniendiagrammDaten([{ shooterName: 'A', results: { dg1: 0, dg3: 90 } }], [1, 2, 3]);
    expect(reihen).toEqual([{ key: 's0', name: 'A' }]);
    expect(punkte.map(p => p.s0)).toEqual([0, null, 90]);
  });
});

describe('mannschaftsergebnisDurchgang', () => {
  it('summiert die besten 3 Ergebnisse', () => {
    expect(mannschaftsergebnisDurchgang([290, 300, 280, 299])).toBe(889);
  });
  it('zählt bei weniger als 3 Ergebnissen die vorhandenen (0 Ringe zählt mit)', () => {
    expect(mannschaftsergebnisDurchgang([290, 0])).toBe(290);
    expect(mannschaftsergebnisDurchgang([])).toBe(0);
  });
});

describe('teamKennzahlen – Einzelwertung', () => {
  it('lässt Mannschaften mit unter 3 Schützen und außer Konkurrenz weg', () => {
    const k = teamKennzahlen([
      { teamName: 'A', averageScore: 890, roundsShot: 2, anzahlSchuetzen: 3 },
      { teamName: 'B', averageScore: 290, roundsShot: 2, anzahlSchuetzen: 1 },
      { teamName: 'C', averageScore: 900, roundsShot: 2, anzahlSchuetzen: 4, ausserKonkurrenz: true },
    ]);
    expect(k.anzahlGewertet).toBe(1);
    expect(k.durchschnitt).toBe(890);
    expect(k.besteMannschaft).toBe('A');
  });
});
