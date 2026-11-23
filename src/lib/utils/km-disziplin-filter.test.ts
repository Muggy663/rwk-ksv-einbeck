import { describe, it, expect } from 'vitest';
import { istDisziplinFuerTyp, parseSpoNummer } from './km-disziplin-filter';

/**
 * Die Nummern stammen aus den tatsächlich in der Datenbank vorhandenen
 * KM-Disziplinen (39 Stück). Der Test hält fest, welche Disziplin in welcher
 * Saison erscheint.
 */
const LUFTDRUCK = ['1.10', '1.11', '1.12', '1.19', '1.20', '1.30', '1.31', '2.10', '2.11', '2.12', '2.17', '2.18', '5.10', '5.11', '5.20', '11.10', '11.11', '11.20', '11.50', '11.51', '12.10'];
const KLEINKALIBER = ['1.35', '1.36', '1.39', '1.40', '1.41', '1.42', '1.43', '1.44', '1.49', '1.60', '1.80'];
const KK_PISTOLE = ['2.20', '2.21', '2.30', '2.40', '2.42', '2.45', '2.60'];
const KEINER = ['6.10', '7.10', '8.10', '9.10', '10.10', '13.10'];

describe('parseSpoNummer', () => {
  it('zerlegt normale und Schüler-Nummern', () => {
    expect(parseSpoNummer('1.10')).toEqual({ major: 1, minor: 10 });
    expect(parseSpoNummer('12.10')).toEqual({ major: 12, minor: 10 });
    expect(parseSpoNummer('2.40S')).toEqual({ major: 2, minor: 40 });
  });
  it('liefert null bei fehlenden oder ungültigen Werten', () => {
    expect(parseSpoNummer(undefined)).toBeNull();
    expect(parseSpoNummer(null)).toBeNull();
    expect(parseSpoNummer('')).toBeNull();
    expect(parseSpoNummer('abc')).toBeNull();
  });
});

describe('istDisziplinFuerTyp', () => {
  it('Luftdruck enthält Luftgewehr, Luftpistole, Armbrust, Licht und Blasrohr', () => {
    LUFTDRUCK.forEach(n => expect(istDisziplinFuerTyp(n, 'LD'), `LD ${n}`).toBe(true));
  });

  it('Luftdruck enthält KEINE Kleinkaliber-Gewehr- und KEINE Pistolen-Disziplinen (25 m / 50 m)', () => {
    [...KLEINKALIBER, ...KK_PISTOLE].forEach(n => expect(istDisziplinFuerTyp(n, 'LD'), `LD ${n}`).toBe(false));
  });

  it('Kleinkaliber enthält nur KK-Gewehr, keine Luftdruck- und keine Pistolen-Disziplinen', () => {
    KLEINKALIBER.forEach(n => expect(istDisziplinFuerTyp(n, 'KK'), `KK ${n}`).toBe(true));
    [...LUFTDRUCK, ...KK_PISTOLE].forEach(n => expect(istDisziplinFuerTyp(n, 'KK'), `KK ${n}`).toBe(false));
  });

  it('Kleinkaliber Pistole enthält 50 m und 25 m Pistole (vorher leer)', () => {
    KK_PISTOLE.forEach(n => expect(istDisziplinFuerTyp(n, 'KKP'), `KKP ${n}`).toBe(true));
    [...LUFTDRUCK, ...KLEINKALIBER].forEach(n => expect(istDisziplinFuerTyp(n, 'KKP'), `KKP ${n}`).toBe(false));
  });

  it('jede Disziplin gehört zu höchstens einem Saison-Typ', () => {
    [...LUFTDRUCK, ...KLEINKALIBER, ...KK_PISTOLE, ...KEINER].forEach(n => {
      const treffer = (['LD', 'KK', 'KKP'] as const).filter(t => istDisziplinFuerTyp(n, t));
      expect(treffer.length, `${n} -> ${treffer.join(',')}`).toBeLessThanOrEqual(1);
    });
  });

  it('unbekannte Nummernblöcke sind keiner dieser drei Saisons zugeordnet', () => {
    KEINER.forEach(n => (['LD', 'KK', 'KKP'] as const).forEach(t => expect(istDisziplinFuerTyp(n, t), `${t} ${n}`).toBe(false)));
  });

  it('Schüler-Varianten (Suffix S) folgen der Hauptdisziplin', () => {
    expect(istDisziplinFuerTyp('1.10S', 'LD')).toBe(true);
    expect(istDisziplinFuerTyp('2.10S', 'LD')).toBe(true);
    expect(istDisziplinFuerTyp('1.10S', 'KK')).toBe(false);
  });

  it('fehlende Nummer wird nirgends angezeigt', () => {
    (['LD', 'KK', 'KKP'] as const).forEach(t => {
      expect(istDisziplinFuerTyp(undefined, t)).toBe(false);
      expect(istDisziplinFuerTyp('', t)).toBe(false);
    });
  });
});
