import { describe, it, expect } from 'vitest';
import { buildShooterIndex, matchMember } from './mitglieder-import-match';

const index = buildShooterIndex([
  { id: 'a', firstName: 'Max', lastName: 'Muster', mitgliedsnummer: '80170001', birthYear: 1980 },
  { id: 'b', firstName: 'Anna', lastName: 'Beispiel', birthYear: 1990 },
  { id: 'c', firstName: 'Anna', lastName: 'Zwilling', birthYear: 1990 },
  { id: 'd', firstName: 'Anna', lastName: 'Zwilling', birthYear: 1990 },
  { id: 'e', firstName: 'Karl', lastName: 'Alt' },
]);

describe('matchMember', () => {
  it('Verbandsnummer ist ein sicherer Treffer', () => {
    expect(matchMember({ vorname: 'X', nachname: 'Y', mitgliedsnummer: '80170001', geburtsjahr: null }, index))
      .toEqual({ matchType: 'mitgliedsnummer', matchedShooterId: 'a' });
  });

  it('Name + Geburtsjahr ist sicher', () => {
    const r = matchMember({ vorname: 'Anna', nachname: 'Beispiel', mitgliedsnummer: '', geburtsjahr: 1990 }, index);
    expect(r).toEqual({ matchType: 'name', matchedShooterId: 'b' });
  });

  it('Name allein ist unklar', () => {
    const r = matchMember({ vorname: 'Anna', nachname: 'Beispiel', mitgliedsnummer: '', geburtsjahr: null }, index);
    expect(r.matchType).toBe('unklar');
    expect(r.matchedShooterId).toBeUndefined();
  });

  it('abweichendes Geburtsjahr ist unklar', () => {
    expect(matchMember({ vorname: 'Anna', nachname: 'Beispiel', mitgliedsnummer: '', geburtsjahr: 1985 }, index).matchType).toBe('unklar');
  });

  it('Schütze ohne Geburtsjahr wird nicht per Name überschrieben', () => {
    expect(matchMember({ vorname: 'Karl', nachname: 'Alt', mitgliedsnummer: '', geburtsjahr: 1950 }, index).matchType).toBe('unklar');
  });

  it('mehrere gleiche Schützen sind unklar', () => {
    expect(matchMember({ vorname: 'Anna', nachname: 'Zwilling', mitgliedsnummer: '', geburtsjahr: 1990 }, index).matchType).toBe('unklar');
  });

  it('andere Verbandsnummer bei gleichem Namen ist unklar', () => {
    expect(matchMember({ vorname: 'Max', nachname: 'Muster', mitgliedsnummer: '80179999', geburtsjahr: 1980 }, index).matchType).toBe('unklar');
  });

  it('unbekannter Name ist neu', () => {
    expect(matchMember({ vorname: 'Neu', nachname: 'Person', mitgliedsnummer: '', geburtsjahr: 2000 }, index).matchType).toBe('neu');
  });
});
describe('matchMember: Kandidaten bei unklar', () => {
  it('nennt die möglichen Treffer', () => {
    const r = matchMember({ vorname: 'Anna', nachname: 'Zwilling', mitgliedsnummer: '', geburtsjahr: 1990 }, index);
    expect(r.matchType).toBe('unklar');
    expect(r.kandidatenIds).toEqual(['c', 'd']);
  });
  it('doppelt vergebene Verbandsnummer ist unklar', () => {
    const idx = buildShooterIndex([
      { id: 'x', firstName: 'A', lastName: 'B', mitgliedsnummer: '123' },
      { id: 'y', firstName: 'C', lastName: 'D', mitgliedsnummer: '123' },
    ]);
    const r = matchMember({ vorname: 'A', nachname: 'B', mitgliedsnummer: '123', geburtsjahr: null }, idx);
    expect(r.matchType).toBe('unklar');
    expect(r.kandidatenIds).toEqual(['x', 'y']);
  });
});
