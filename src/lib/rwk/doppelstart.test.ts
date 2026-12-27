import { describe, it, expect } from 'vitest';
import { findeDoppelstarts, gleichePerson } from './doppelstart';

describe('gleichePerson', () => {
  it('gleiche Nummer ist sicher dieselbe Person, auch mit führender 0', () => {
    expect(gleichePerson({ id: 'a', verbandsnummer: '80010019' }, { id: 'b', mitgliedsnummer: '080010019' })).toBe('sicher');
  });
  it('gleicher Name und Jahrgang ist vermutlich dieselbe Person', () => {
    expect(gleichePerson({ id: 'a', firstName: 'Max', lastName: 'Muster', birthYear: 1980 }, { id: 'b', firstName: ' max ', lastName: 'MUSTER', birthYear: 1980 })).toBe('vermutlich');
  });
  it('gleicher Name, anderer Jahrgang ist eine andere Person', () => {
    expect(gleichePerson({ id: 'a', firstName: 'Max', lastName: 'Muster', birthYear: 1980 }, { id: 'b', firstName: 'Max', lastName: 'Muster', birthYear: 2005 })).toBeNull();
  });
  it('kurze Nummern zählen nicht als Treffer', () => {
    expect(gleichePerson({ id: 'a', mitgliedsnummer: '12' }, { id: 'b', mitgliedsnummer: '12', firstName: 'X' })).toBeNull();
  });
});

describe('findeDoppelstarts', () => {
  const eigene = [
    { id: 'e1', firstName: 'Anna', lastName: 'Doppel', birthYear: 1990, mitgliedsnummer: '80170001', verbandsnummer: '80010005', clubId: 'ein' },
    { id: 'e2', firstName: 'Bernd', lastName: 'Nur', birthYear: 1970, mitgliedsnummer: '80170002', clubId: 'ein' },
  ];
  const fremde = [
    { id: 'f1', firstName: 'Anna', lastName: 'Doppel', birthYear: 1990, mitgliedsnummer: '80010005', clubId: 'ave' },
    { id: 'f2', firstName: 'Bernd', lastName: 'Nur', birthYear: 1971, clubId: 'ave' },
  ];
  const teams = [
    { id: 't1', name: 'Avendshausen I', clubId: 'ave', leagueType: 'LGA', shooterIds: ['f1', 'f2'] },
    { id: 't2', name: 'Einbeck I', clubId: 'ein', leagueType: 'LGA', shooterIds: ['e1'] },
  ];
  it('findet die Person im anderen Verein, ignoriert eigene Mannschaften und andere Jahrgänge', () => {
    const r = findeDoppelstarts(eigene, teams, fremde, 'ein');
    expect(r.e1).toEqual([{ teamId: 't1', mannschaft: 'Avendshausen I', clubId: 'ave', leagueType: 'LGA', sicher: true }]);
    expect(r.e2).toBeUndefined();
  });
});
