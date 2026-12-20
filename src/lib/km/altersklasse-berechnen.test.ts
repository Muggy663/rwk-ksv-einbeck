import { describe, it, expect } from 'vitest';
import {
  berechneMeldungsKlasse,
  klasseZumSpeichern,
  klassenAenderungen,
  passtKlasseZuMitgliedern,
} from './altersklasse-berechnen';
import type { KmAltersklasse } from '@/lib/utils/altersklassen';

const klassen: KmAltersklasse[] = [
  { name: 'Schüler', minAlter: 0, maxAlter: 14, geschlecht: 2 },
  { name: 'Jugend', minAlter: 15, maxAlter: 16, geschlecht: 2 },
  { name: 'Herren I', minAlter: 17, maxAlter: 40, geschlecht: 1 },
  { name: 'Damen I', minAlter: 17, maxAlter: 40, geschlecht: 0 },
  { name: 'Herren II', minAlter: 41, maxAlter: 50, geschlecht: 1 },
  { name: 'Damen II', minAlter: 41, maxAlter: 50, geschlecht: 0 },
];

describe('berechneMeldungsKlasse', () => {
  it('berechnet die Klasse aus Geburtsjahr, Geschlecht und Saisonjahr', () => {
    const k = (saisonJahr: number) =>
      berechneMeldungsKlasse({
        schuetze: { birthYear: 1990, gender: 'male' },
        disziplin: { auflage: false, spoNummer: '1.10' },
        saisonJahr,
        altersklassen: klassen,
      });
    expect(k(2030)).toBe('Herren I');
    expect(k(2031)).toBe('Herren II'); // 41 Jahre
  });
  it('liefert null, wenn Daten fehlen', () => {
    const basis = { disziplin: { auflage: false }, saisonJahr: 2030, altersklassen: klassen };
    expect(berechneMeldungsKlasse({ ...basis, schuetze: { gender: 'male' } })).toBeNull();
    expect(berechneMeldungsKlasse({ ...basis, schuetze: { birthYear: 1990 } })).toBeNull();
    expect(berechneMeldungsKlasse({ ...basis, schuetze: null })).toBeNull();
    expect(berechneMeldungsKlasse({ ...basis, schuetze: { birthYear: 1990, gender: 'male' }, disziplin: null })).toBeNull();
    expect(berechneMeldungsKlasse({ ...basis, saisonJahr: null, schuetze: { birthYear: 1990, gender: 'male' } })).toBeNull();
  });
});

describe('klasseZumSpeichern', () => {
  it('nimmt die berechnete Klasse, sonst die gespeicherte', () => {
    expect(klasseZumSpeichern('Herren II', 'Herren I')).toBe('Herren II');
    expect(klasseZumSpeichern(null, 'Herren I')).toBe('Herren I');
    expect(klasseZumSpeichern(null, undefined)).toBeNull();
    expect(klasseZumSpeichern(null, '')).toBeNull();
  });
});

describe('klassenAenderungen', () => {
  it('meldet nur abweichende Klassen und ignoriert nicht berechenbare', () => {
    const r = klassenAenderungen(
      [
        { id: 'a', altersklasse: 'Herren I' },
        { id: 'b', altersklasse: 'Herren II' },
        { id: 'c', altersklasse: 'Herren I' },
        { id: 'd' },
      ],
      { a: 'Herren II', b: 'Herren II', c: null, d: 'Damen I' }
    );
    expect(r).toEqual([
      { id: 'a', alt: 'Herren I', neu: 'Herren II' },
      { id: 'd', alt: null, neu: 'Damen I' },
    ]);
  });
});

describe('passtKlasseZuMitgliedern', () => {
  it('passt ohne andere Mitglieder oder bei unbekannter Klasse', () => {
    expect(passtKlasseZuMitgliedern('1.10', [], 'Herren I')).toBe(true);
    expect(passtKlasseZuMitgliedern('1.10', ['Herren I'], 'Unbekannt')).toBe(true);
  });
  it('erkennt einen Gruppenwechsel (Schüler passt nicht zu Herren)', () => {
    expect(passtKlasseZuMitgliedern('1.10', ['Herren I', 'Herren I'], 'Schüler')).toBe(false);
    expect(passtKlasseZuMitgliedern('1.10', ['Herren I', 'Herren I'], 'Herren I')).toBe(true);
  });
});
