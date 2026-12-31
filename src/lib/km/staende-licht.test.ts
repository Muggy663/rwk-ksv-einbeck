import { describe, it, expect } from 'vitest';
import { istLichtDisziplin, pruefeStandBelegung, schiebeKette, standErlaubtFuer, verteileAufStaende } from './staende';
import { recalculateAllPositions } from '@/app/km-orga/startlisten/_lib/startlisten-positionen';

const LICHT = ['Lichtgewehr', 'Lichtgewehr 3-stellung', 'Faszination Lichtgewehr', 'Lichtpistole', 'Faszination Lichtpistole'];
const ANDERE = ['Luftgewehr', 'Luftpistole', 'Luftgewehr Auflage', 'Blasrohr', 'Armbrust 10m', 'Armbrust 30m', 'Luftpistole Auflage'];

describe('Stand 101/102 nur für Lichtgewehr und Lichtpistole', () => {
  it('erkennt alle Licht-Disziplinen und sonst keine', () => {
    for (const d of LICHT) expect(istLichtDisziplin(d)).toBe(true);
    for (const d of ANDERE) expect(istLichtDisziplin(d)).toBe(false);
    expect(istLichtDisziplin(undefined)).toBe(false);
  });
  it('Sonderstände nur für Licht, normale Stände für alle', () => {
    expect(standErlaubtFuer(101, 'Lichtpistole')).toBe(true);
    expect(standErlaubtFuer(102, 'Faszination Lichtgewehr')).toBe(true);
    expect(standErlaubtFuer(101, 'Luftpistole')).toBe(false);
    expect(standErlaubtFuer(102, 'Blasrohr')).toBe(false);
    expect(standErlaubtFuer(101, undefined)).toBe(false);
    expect(standErlaubtFuer(5, 'Luftpistole')).toBe(true);
    expect(standErlaubtFuer(5, 'Lichtpistole')).toBe(true);
  });
  it('Verteilung: Luftpistole nie auf 101/102, auch wenn dort Plätze frei sind', () => {
    const starter = Array.from({ length: 14 }, () => ({ disziplin: 'Luftpistole' }));
    const r = verteileAufStaende(starter, [4, 5, 6, 7, 8, 9, 101, 102]);
    expect(r.every((s) => s && s.stand !== 101 && s.stand !== 102)).toBe(true);
    expect(r[5]).toEqual({ durchgang: 1, stand: 9 });
    expect(r[6]).toEqual({ durchgang: 2, stand: 4 }); // nächster Durchgang, 101/102 bleiben leer
  });
  it('Verteilung: Lichtstarter belegen zuerst 101/102 und geben normale Stände frei', () => {
    const starter = [{ disziplin: 'Lichtpistole' }, { disziplin: 'Lichtgewehr' }, { disziplin: 'Lichtpistole' }, { disziplin: 'Luftpistole' }];
    const r = verteileAufStaende(starter, [4, 5, 6, 101, 102]);
    expect(r[0]).toEqual({ durchgang: 1, stand: 101 });
    expect(r[1]).toEqual({ durchgang: 1, stand: 102 });
    expect(r[2]).toEqual({ durchgang: 1, stand: 4 }); // Sonderstände voll, Licht darf auch normale Stände
    expect(r[3]).toEqual({ durchgang: 1, stand: 5 });
  });
  it('Verteilung: nur 101/102 gewählt und ein Starter ohne Licht gibt null zurück', () => {
    expect(verteileAufStaende([{ disziplin: 'Luftpistole' }], [101, 102])).toEqual([null]);
  });
  it('recalculateAllPositions hält die Regel ein und lässt unplatzierbare Starter unverändert', () => {
    const liste = [
      { id: 'a', disziplin: 'Lichtpistole' },
      { id: 'b', disziplin: 'Luftpistole' },
      { id: 'c', disziplin: 'Luftpistole', stand: '7', startzeit: '08:00', durchgang: 9 },
    ] as any[];
    const r = recalculateAllPositions(liste, { staende: [101, 102, 5], durchgang: 50, wechsel: 10, startzeit: '14:00' });
    expect(r[0].stand).toBe('101');
    expect(r[1].stand).toBe('5');
    expect(r[2].durchgang).toBe(2); // 5 ist in Durchgang 1 belegt
    const nur = recalculateAllPositions([{ id: 'x', disziplin: 'Luftpistole', stand: '3', startzeit: '09:00', durchgang: 4 }] as any[], { staende: [101, 102] });
    expect(nur[0].stand).toBe('3');
    expect(nur[0].durchgang).toBe(4);
  });
  it('Prüfung meldet Nicht-Licht auf 101', () => {
    expect(pruefeStandBelegung([{ stand: '101', startzeit: '14:00', disziplin: 'Luftpistole' }], [4, 101])).toContain('nur für Lichtgewehr');
    expect(pruefeStandBelegung([{ stand: '101', startzeit: '14:00', disziplin: 'Lichtpistole' }], [4, 101])).toBeNull();
  });
  it('Schiebekette: Nicht-Licht rückt nie auf 101', () => {
    const k = schiebeKette([4, 5, 9, 101, 102], [{ stand: 9, disziplin: 'Luftpistole' }], 9);
    expect(k.size).toBe(0); // 9 -> kein erlaubter Folgestand, bleibt doppelt (Konflikt sichtbar)
    const l = schiebeKette([4, 5, 9, 101, 102], [{ stand: 9, disziplin: 'Lichtpistole' }], 9);
    expect(l.get(9)).toBe(101);
    // einfache Zahlen wie bisher
    expect([...schiebeKette([4, 5, 6, 7], [5, 6], 5).entries()]).toEqual([[5, 6], [6, 7]]);
  });
});
