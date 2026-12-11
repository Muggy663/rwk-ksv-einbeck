import { describe, it, expect } from 'vitest';
import { winterPhase, tageBisHeiligabend, tageBisNeujahr, neuesJahr, winterGruss, phaseAusVorschau, tagInDeutschland } from './winterzeit';

const d = (jahr: number, monat: number, tag: number) => ({ jahr, monat, tag });

describe('winterzeit', () => {
  it('Phasen nach Datum', () => {
    expect(winterPhase(d(2026, 11, 30))).toBeNull();
    expect(winterPhase(d(2026, 12, 1))).toBe('advent');
    expect(winterPhase(d(2026, 12, 23))).toBe('advent');
    expect(winterPhase(d(2026, 12, 24))).toBe('weihnachten');
    expect(winterPhase(d(2026, 12, 26))).toBe('weihnachten');
    expect(winterPhase(d(2026, 12, 27))).toBe('silvester');
    expect(winterPhase(d(2026, 12, 31))).toBe('silvester');
    expect(winterPhase(d(2027, 1, 1))).toBe('neujahr');
    expect(winterPhase(d(2027, 1, 6))).toBe('neujahr');
    expect(winterPhase(d(2027, 1, 7))).toBeNull();
  });

  it('Countdowns und neues Jahr', () => {
    expect(tageBisHeiligabend(d(2026, 12, 9))).toBe(15);
    expect(tageBisHeiligabend(d(2026, 12, 23))).toBe(1);
    expect(tageBisNeujahr(d(2026, 12, 27))).toBe(5);
    expect(tageBisNeujahr(d(2026, 12, 31))).toBe(1);
    expect(neuesJahr(d(2026, 12, 28))).toBe(2027);
    expect(neuesJahr(d(2027, 1, 2))).toBe(2027);
  });

  it('Grüße passen zur Phase', () => {
    expect(winterGruss('advent', d(2026, 12, 9)).hinweis).toBe('⭐ Noch 15 Tage bis Heiligabend');
    expect(winterGruss('advent', d(2026, 12, 23)).hinweis).toBe('⭐ Morgen ist Heiligabend!');
    expect(winterGruss('weihnachten', d(2026, 12, 24)).titel).toContain('Heiligabend');
    expect(winterGruss('silvester', d(2026, 12, 31)).hinweis).toBe('🥂 Heute ist Silvester!');
    expect(winterGruss('silvester', d(2026, 12, 28)).titel).toContain('2027');
    expect(winterGruss('neujahr', d(2027, 1, 1)).titel).toBe('🥂 Frohes neues Jahr 2027!');
  });

  it('deutsche Zeit: 31.12. 23:30 UTC ist in Deutschland schon Neujahr', () => {
    expect(tagInDeutschland(new Date(Date.UTC(2026, 11, 31, 23, 30)))).toEqual(d(2027, 1, 1));
  });

  it('Vorschau-Schalter', () => {
    expect(phaseAusVorschau('silvester')).toBe('silvester');
    expect(phaseAusVorschau('aus')).toBe('aus');
    expect(phaseAusVorschau('quatsch')).toBeNull();
    expect(phaseAusVorschau(null)).toBeNull();
  });
});
