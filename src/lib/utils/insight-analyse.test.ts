import { describe, it, expect } from 'vitest';
import { teamTrend, schuetzenTrend, ausgeglichenheit, prognoseBelastbar } from './insight-analyse';

describe('teamTrend', () => {
  it('liefert unknown unter 3 Durchgängen', () => {
    expect(teamTrend([1000, 1100])).toBe('unknown');
  });
  it('erkennt steigend, fallend, stabil', () => {
    expect(teamTrend([1000, 1000, 1100])).toBe('up');
    expect(teamTrend([1100, 1100, 1000])).toBe('down');
    expect(teamTrend([1000, 1005, 1002])).toBe('stable');
  });
});

describe('schuetzenTrend', () => {
  it('liefert null bei zu wenig Daten', () => {
    expect(schuetzenTrend([90, 91])).toBeNull();
  });
  it('erkennt steigenden Trend', () => {
    expect(schuetzenTrend([85, 90, 95])?.trend).toBe('rising');
  });
  it('zählt 0 Ringe als Wert', () => {
    expect(schuetzenTrend([0, 0, 0])?.trend).toBe('stable');
  });
});

describe('ausgeglichenheit', () => {
  it('liefert null statt NaN bei fehlenden Daten', () => {
    expect(ausgeglichenheit([])).toBeNull();
    expect(ausgeglichenheit([0, 0])).toBeNull();
    expect(ausgeglichenheit([1000])).toBeNull();
  });
  it('liefert Wert zwischen 0 und 1', () => {
    const r = ausgeglichenheit([1000, 1000, 1000]);
    expect(r?.wert).toBe(1);
  });
});

describe('prognoseBelastbar', () => {
  it('braucht genug Teams mit je 3 Durchgängen', () => {
    expect(prognoseBelastbar([{ roundsPlayed: 3 }, { roundsPlayed: 3 }, { roundsPlayed: 3 }])).toBe(false);
    expect(prognoseBelastbar([3, 3, 3, 2].map(r => ({ roundsPlayed: r })))).toBe(false);
    expect(prognoseBelastbar([3, 3, 4, 3].map(r => ({ roundsPlayed: r })))).toBe(true);
  });
});
