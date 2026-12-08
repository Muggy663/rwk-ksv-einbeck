import { describe, it, expect } from 'vitest';
import { bestimmeDurchgangszahl } from './durchgaenge';

describe('bestimmeDurchgangszahl', () => {
  it.each(['LG', 'LGA', 'LGS', 'LP', 'LPA', 'LD'])('Luftdruck %s hat 5 Durchgänge (inkl. LGS)', (typ) => {
    expect(bestimmeDurchgangszahl(typ)).toBe(5);
  });

  it.each(['KK', 'KKG', 'KKP'])('%s hat 5 Durchgänge', (typ) => {
    expect(bestimmeDurchgangszahl(typ)).toBe(5);
  });

  it('wirft bei unbekannter Disziplin statt 5 zu raten', () => {
    expect(() => bestimmeDurchgangszahl('XYZ')).toThrow(/nicht bekannt/);
    expect(() => bestimmeDurchgangszahl(undefined)).toThrow();
  });

  it('der Fehler ist als nicht wiederholbar markiert', () => {
    try {
      bestimmeDurchgangszahl('XYZ');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('not-found');
    }
  });
});
