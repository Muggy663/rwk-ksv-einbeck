import { describe, it, expect } from 'vitest';
import { standZahl, startzeitMinuten } from './startliste-pdf';
import { mitgliedsnummerAnzeige, mitgliedsnummerSpeichern } from '@/lib/members/stammdaten';

describe('Startlisten-PDF Sortierung', () => {
  it('Startzeiten nach Uhrzeit, nicht als Text', () => {
    const zeiten = ['14:00', '9:30', '10:15'].sort((a, b) => startzeitMinuten(a) - startzeitMinuten(b));
    expect(zeiten).toEqual(['9:30', '10:15', '14:00']);
  });
  it('ungültiger Stand kommt ans Ende statt NaN', () => {
    expect(standZahl('N/A')).toBe(9999);
    expect(standZahl(undefined)).toBe(9999);
    expect(standZahl('3')).toBe(3);
    expect([standZahl('N/A'), standZahl(2), standZahl('1')].sort((a, b) => a - b)).toEqual([1, 2, 9999]);
  });
});

describe('Mitgliedsnummer Anzeige', () => {
  it('zeigt die führende 0 wie in Mitcom', () => {
    expect(mitgliedsnummerAnzeige('80170131')).toBe('080170131');
    expect(mitgliedsnummerAnzeige('')).toBe('');
    expect(mitgliedsnummerAnzeige(undefined)).toBe('');
    expect(mitgliedsnummerAnzeige('1234')).toBe('1234');
    // Verbandsnummer aus einem anderen Kreis (02...) und neunstellige Nummern (15...)
    expect(mitgliedsnummerAnzeige('20060134')).toBe('020060134');
    expect(mitgliedsnummerAnzeige('150560064')).toBe('150560064');
  });
  it('speichert ohne führende 0 (beide Eingaben ergeben dasselbe)', () => {
    expect(mitgliedsnummerSpeichern('080170131')).toBe('80170131');
    expect(mitgliedsnummerSpeichern('80170131')).toBe('80170131');
    expect(mitgliedsnummerSpeichern(' 080170131 ')).toBe('80170131');
    expect(mitgliedsnummerSpeichern('020060134')).toBe('20060134');
    expect(mitgliedsnummerSpeichern('150560064')).toBe('150560064');
  });
});
