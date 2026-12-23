import { describe, it, expect } from 'vitest';
import { berechneVerschiebung, istUeberfuellt, MANNSCHAFT_MAX_BEIM_VERSCHIEBEN } from './mannschaft-verschieben';
import { pruefeNeueSchuetzen } from './mannschaft-pruefung';

describe('berechneVerschiebung', () => {
  it('verschiebt einen Schützen von einer Mannschaft in eine andere', () => {
    const r = berechneVerschiebung(['a', 'b', 'c'], ['d', 'e', 'f'], 'b');
    expect(r.fehler).toBeUndefined();
    expect(r.von).toEqual(['a', 'c']);
    expect(r.nach).toEqual(['d', 'e', 'f', 'b']);
  });

  it('nimmt einen Schützen aus "Noch ohne Mannschaft" auf', () => {
    const r = berechneVerschiebung(null, ['a', 'b'], 'x');
    expect(r).toEqual({ von: null, nach: ['a', 'b', 'x'] });
  });

  it('entfernt einen Schützen in "Noch ohne Mannschaft"', () => {
    const r = berechneVerschiebung(['a', 'b', 'c'], null, 'c');
    expect(r).toEqual({ von: ['a', 'b'], nach: null });
  });

  it('lehnt ab, wenn der Schütze nicht in der Quelle steht oder schon im Ziel', () => {
    expect(berechneVerschiebung(['a'], ['b'], 'z').fehler).toBeTruthy();
    expect(berechneVerschiebung(['a'], ['a'], 'a').fehler).toBeTruthy();
    expect(berechneVerschiebung(null, null, 'a').fehler).toBeTruthy();
  });
});

describe('istUeberfuellt', () => {
  it('meldet mehr als 3 Schützen', () => {
    expect(istUeberfuellt(['a', 'b', 'c'])).toBe(false);
    expect(istUeberfuellt(['a', 'b', 'c', 'd'])).toBe(true);
    expect(istUeberfuellt(undefined)).toBe(false);
  });
});

describe('Prüfung beim Verschieben', () => {
  const basis = {
    team: { id: 'T2', vereinId: 'V1', disziplinId: 'D1', schuetzenIds: ['d', 'e', 'f'] },
    saisonId: 'S1',
    istOrga: false,
    schuetzen: ['b'].map(id => ({ id, kmClubId: 'V1' })),
    meldungen: [{ schuetzeId: 'b', disziplinId: 'D1', saisonId: 'S1', altersklasse: 'Herren I' }],
    andereMannschaften: [{ id: 'T1', disziplinId: 'D1', schuetzenIds: ['a', 'b', 'c'] }],
    spoNummer: '1.10',
  };

  it('erlaubt 4 Schützen beim Verschieben, wenn die Quelle ignoriert wird', () => {
    const r = pruefeNeueSchuetzen({
      ...basis,
      neueIds: ['d', 'e', 'f', 'b'],
      maxSchuetzen: MANNSCHAFT_MAX_BEIM_VERSCHIEBEN,
      ignoriereMannschaften: ['T1'],
    });
    expect(r.fehler).toEqual([]);
  });

  it('lehnt 4 Schützen ohne Verschieben-Modus weiterhin ab', () => {
    const r = pruefeNeueSchuetzen({ ...basis, neueIds: ['d', 'e', 'f', 'b'], ignoriereMannschaften: ['T1'] });
    expect(r.fehler.join(' ')).toContain('höchstens 3');
  });

  it('lehnt 5 Schützen auch beim Verschieben ab', () => {
    const r = pruefeNeueSchuetzen({
      ...basis,
      team: { ...basis.team, schuetzenIds: ['d', 'e', 'f', 'g'] },
      neueIds: ['d', 'e', 'f', 'g', 'b'],
      maxSchuetzen: MANNSCHAFT_MAX_BEIM_VERSCHIEBEN,
      ignoriereMannschaften: ['T1'],
    });
    expect(r.fehler.join(' ')).toContain('höchstens 4');
  });

  it('meldet den Schützen als doppelt, wenn die Quelle nicht ignoriert wird', () => {
    const r = pruefeNeueSchuetzen({ ...basis, neueIds: ['d', 'e', 'b'] });
    expect(r.fehler.join(' ')).toContain('schon in der Mannschaft');
  });
});
