import { describe, it, expect } from 'vitest';
import { findDuplicatesToDelete, findImportsToDelete, chunk, duplicateKey } from '../shooter-cleanup';

describe('shooter-cleanup', () => {
  it('gruppiert nur bei gleichem Verein, Name und Geburtsjahr', () => {
    const list = [
      { id: 'a', clubId: 'c1', firstName: 'Max', lastName: 'Muster', birthYear: 1980 },
      { id: 'b', clubId: 'c1', firstName: 'max', lastName: 'Muster', birthYear: 1980 },
      { id: 'c', clubId: 'c2', firstName: 'Max', lastName: 'Muster', birthYear: 1980 },
      { id: 'd', clubId: 'c1', firstName: 'Max', lastName: 'Muster', birthYear: 1990 },
    ];
    const del = findDuplicatesToDelete(list);
    expect(del.map((s) => s.id)).toEqual(['b']);
  });

  it('löscht nie alle einer Gruppe und nie RWK-Teilnehmer', () => {
    const list = [
      { id: 'a', clubId: 'c1', name: 'Anna', birthYear: 1970, rwkClubId: 'c1' },
      { id: 'b', clubId: 'c1', name: 'Anna', birthYear: 1970 },
      { id: 'c', clubId: 'c1', name: 'Anna', birthYear: 1970, rwkClubId: 'c1' },
    ];
    expect(findDuplicatesToDelete(list).map((s) => s.id)).toEqual(['b']);
    const two = [
      { id: 'x', clubId: 'c1', name: 'Bo', birthYear: 1970 },
      { id: 'y', clubId: 'c1', name: 'Bo', birthYear: 1970 },
    ];
    expect(findDuplicatesToDelete(two)).toHaveLength(1);
  });

  it('ignoriert Datensätze ohne Geburtsjahr oder Verein', () => {
    expect(duplicateKey({ id: 'a', clubId: 'c1', name: 'X' })).toBeNull();
    expect(findDuplicatesToDelete([{ id: 'a', name: 'X', birthYear: 1 }, { id: 'b', name: 'X', birthYear: 1 }])).toEqual([]);
  });

  it('findImportsToDelete schont RWK-Teilnehmer', () => {
    const list = [
      { id: 'a', createdAt: 1 },
      { id: 'b', createdAt: 1, rwkClubId: 'c' },
      { id: 'c' },
    ];
    expect(findImportsToDelete(list).map((s) => s.id)).toEqual(['a']);
  });

  it('chunk teilt in Blöcke', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 400)).toEqual([]);
  });
});
