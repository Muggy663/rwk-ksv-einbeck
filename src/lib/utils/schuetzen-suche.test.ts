import { describe, it, expect } from 'vitest';
import { praefixVarianten, passtZuBegriffen, eindeutigNachSchluessel, mitBegrenzterParallelitaet } from './schuetzen-suche';

describe('praefixVarianten', () => {
  it('liefert Eingabe und kapitalisierte Fassung ohne Doppelte', () => {
    expect(praefixVarianten('max muster')).toEqual(['max muster', 'Max Muster']);
    expect(praefixVarianten('Max')).toEqual(['Max']);
    expect(praefixVarianten('   ')).toEqual([]);
  });
});

describe('passtZuBegriffen', () => {
  it('verlangt alle Begriffe, Reihenfolge egal', () => {
    expect(passtZuBegriffen('Max Mustermann', 'muster max')).toBe(true);
    expect(passtZuBegriffen('Max Mustermann', 'erika')).toBe(false);
  });
});

describe('eindeutigNachSchluessel', () => {
  it('entfernt nur identische Dokumente, nicht gleiche Jahr/Durchgang-Kombinationen', () => {
    const items = [
      { q: 'a', id: '1', jahr: 2025, dg: 1 },
      { q: 'a', id: '1', jahr: 2025, dg: 1 },
      { q: 'a', id: '2', jahr: 2025, dg: 1 },
    ];
    expect(eindeutigNachSchluessel(items, i => `${i.q}/${i.id}`)).toHaveLength(2);
  });
});

describe('mitBegrenzterParallelitaet', () => {
  it('begrenzt die Gleichzeitigkeit und meldet Fehler je Aufgabe', async () => {
    let laufend = 0;
    let maximal = 0;
    const aufgabe = (i: number) => async () => {
      laufend++;
      maximal = Math.max(maximal, laufend);
      await new Promise(r => setTimeout(r, 5));
      laufend--;
      if (i === 3) throw new Error('x');
      return i;
    };
    const res = await mitBegrenzterParallelitaet(Array.from({ length: 8 }, (_, i) => aufgabe(i)), 3);
    expect(maximal).toBeLessThanOrEqual(3);
    expect(res.map(r => r.status)[3]).toBe('rejected');
    expect(res.filter(r => r.status === 'fulfilled')).toHaveLength(7);
  });
});
