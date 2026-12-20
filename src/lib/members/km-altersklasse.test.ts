import { describe, it, expect } from 'vitest';
import { aktivesSaisonJahr, berechneKmAltersklassen } from './km-altersklasse';
import type { KmAltersklasse } from '@/lib/utils/altersklassen';

const klassen: KmAltersklasse[] = [
  { name: 'Herren I', minAlter: 21, maxAlter: 40, geschlecht: 1 },
  { name: 'Herren II', minAlter: 41, maxAlter: 50, geschlecht: 1 },
  { name: 'Senioren I', minAlter: 51, maxAlter: 60, geschlecht: 1 },
  { name: 'Schüler männl.', minAlter: 0, maxAlter: 14, geschlecht: 1 },
];

describe('aktivesSaisonJahr', () => {
  it('nimmt das größte Jahr der aktiven Saisons', () => {
    expect(aktivesSaisonJahr([
      { status: 'aktiv', jahr: 2030 },
      { status: 'Aktiv', jahr: '2031' },
      { status: 'archiviert', jahr: 2040 },
    ])).toBe(2031);
  });
  it('null ohne aktive Saison', () => {
    expect(aktivesSaisonJahr([{ status: 'archiviert', jahr: 2030 }])).toBeNull();
    expect(aktivesSaisonJahr([])).toBeNull();
    expect(aktivesSaisonJahr(undefined)).toBeNull();
  });
});

describe('berechneKmAltersklassen', () => {
  it('zeigt Freihand und Auflage getrennt', () => {
    const r = berechneKmAltersklassen({ birthYear: 1980, gender: 'male' }, klassen, 2026);
    expect(r.freihand).toBe('Herren II');
    // 46 Jahre: in den Testklassen gibt es keine passende Auflage-Klasse
    expect(r.auflage).toBe('—');
  });
  it('Auflage 51-60 ist Senioren I', () => {
    const r = berechneKmAltersklassen({ birthYear: 1970, gender: 'male' }, klassen, 2026);
    expect(r.auflage).toBe('Senioren I');
  });
  it('Kinder bekommen eine Klasse', () => {
    expect(berechneKmAltersklassen({ birthYear: 2016, gender: 'male', sondergenehmigung: true }, klassen, 2026).freihand).toBe('Schüler männl.');
  });
  it('ohne Angaben "—"', () => {
    expect(berechneKmAltersklassen({ birthYear: 1980, gender: 'unknown' }, klassen, 2026)).toEqual({ freihand: '—', auflage: '—' });
    expect(berechneKmAltersklassen({ gender: 'male' }, klassen, 2026).freihand).toBe('—');
  });
});
