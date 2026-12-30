import { describe, it, expect } from 'vitest';
import { ALLE_STAENDE, auswahlListe, naechsterStand, pruefeStandBelegung, schiebeKette, standBereich, standeKurztext } from './staende';
import { recalculateAllPositions } from '@/app/km-orga/startlisten/_lib/startlisten-positionen';

describe('Stände', () => {
  it('bietet 1 bis 15 und 101/102 an', () => {
    expect(ALLE_STAENDE).toHaveLength(17);
    expect(ALLE_STAENDE[0]).toBe(1);
    expect(ALLE_STAENDE[14]).toBe(15);
    expect(ALLE_STAENDE.slice(-2)).toEqual([101, 102]);
  });
  it('Bereich 4 bis 9 beginnt nicht bei 1', () => {
    expect(standBereich(4, 9)).toEqual([4, 5, 6, 7, 8, 9]);
  });
  it('Bereich mit vertauschten oder unsinnigen Grenzen', () => {
    expect(standBereich(9, 4)).toEqual([4, 5, 6, 7, 8, 9]);
    expect(standBereich(0, 2)).toEqual([1, 2]);
    expect(standBereich(1, 500)).toHaveLength(40);
  });
  it('alte Startlisten mit Stand 16 bleiben auswählbar', () => {
    expect(auswahlListe([1, 16])).toContain(16);
    expect(auswahlListe([])).toEqual(ALLE_STAENDE);
  });
  it('nächster Stand überspringt Lücken', () => {
    expect(naechsterStand([4, 5, 7, 101], 5)).toBe(7);
    expect(naechsterStand([4, 5, 7, 101], 7)).toBe(101);
    expect(naechsterStand([4, 5], 5)).toBeUndefined();
  });
  it('Kurztext', () => {
    expect(standeKurztext([4, 5, 6, 7, 8, 9])).toBe('4-9');
    expect(standeKurztext([1, 2, 3, 4, 5, 7, 101])).toBe('1-5, 7, 101');
    expect(standeKurztext([1, 2])).toBe('1, 2');
  });
  it('Schiebekette nur bei Kollision', () => {
    expect(schiebeKette([4, 5, 6, 7], [4, 6], 5).size).toBe(0);
    const k = schiebeKette([4, 5, 6, 7], [5, 6], 5);
    expect([...k.entries()]).toEqual([[5, 6], [6, 7]]);
  });
  it('erkennt Starter auf nicht gewählten Ständen und doppelte Belegung', () => {
    const ok = [{ stand: '4', startzeit: '14:00' }, { stand: '5', startzeit: '14:00' }, { stand: '4', startzeit: '15:00' }];
    expect(pruefeStandBelegung(ok, [4, 5, 6])).toBeNull();
    expect(pruefeStandBelegung([{ stand: '2', startzeit: '14:00' }], [4, 5, 6])).toContain('gehört nicht');
    expect(pruefeStandBelegung([{ stand: '4', startzeit: '14:00' }, { stand: '4', startzeit: '14:00' }], [4, 5])).toContain('doppelt');
    expect(pruefeStandBelegung([{ stand: 'N/A', startzeit: '14:00' }], [4])).toContain('gehört nicht');
  });
  it('Verteilung beginnt am ersten gewählten Stand (Luftpistole ab Stand 4)', () => {
    const liste = Array.from({ length: 8 }, (_, i) => ({ id: String(i) })) as any[];
    const r = recalculateAllPositions(liste, { staende: [4, 5, 6, 7, 8, 9], durchgang: 50, wechsel: 10, startzeit: '14:00' } as any);
    expect(r[0].stand).toBe('4');
    expect(r[5].stand).toBe('9');
    expect(r[6].stand).toBe('4');
    expect(r[6].durchgang).toBe(2);
  });
});
