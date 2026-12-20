import { describe, it, expect } from 'vitest';
import { istGueltigesGeburtsjahr, maxGeburtsjahr, normalisiereName } from './stammdaten';

describe('Geburtsjahr', () => {
  const jetzt = new Date(2031, 5, 1);
  it('Obergrenze ist das aktuelle Jahr', () => {
    expect(maxGeburtsjahr(jetzt)).toBe(2031);
    expect(istGueltigesGeburtsjahr(2031, jetzt)).toBe(true);
    expect(istGueltigesGeburtsjahr(2032, jetzt)).toBe(false);
    expect(istGueltigesGeburtsjahr(2022, jetzt)).toBe(true);
  });
  it('Untergrenze 1900, nur ganze Zahlen', () => {
    expect(istGueltigesGeburtsjahr(1900, jetzt)).toBe(true);
    expect(istGueltigesGeburtsjahr(1899, jetzt)).toBe(false);
    expect(istGueltigesGeburtsjahr(1980.5, jetzt)).toBe(false);
    expect(istGueltigesGeburtsjahr(NaN, jetzt)).toBe(false);
    expect(istGueltigesGeburtsjahr('1980', jetzt)).toBe(false);
  });
});

describe('normalisiereName', () => {
  it('bereinigt Leerzeichen', () => {
    expect(normalisiereName('  Anna   Maria ')).toBe('Anna Maria');
    expect(normalisiereName(undefined)).toBe('');
  });
});
