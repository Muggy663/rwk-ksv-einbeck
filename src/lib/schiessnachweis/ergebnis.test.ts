import { describe, it, expect } from 'vitest';
import { leseErgebnis, schreibeErgebnis, ausSerien, pruefeErgebnis, leseEingabe, zahlDe, ergebnisText, proSchuss, bereinigeSerien } from './ergebnis';

describe('leseErgebnis – alle gespeicherten Varianten', () => {
  it('Wizard alt: ergebnis = ganz, ergebnisZehntel = Zehntel', () => {
    expect(leseErgebnis({ ergebnis: 337, ergebnisZehntel: 345.6 })).toEqual({ ganz: 337, zehntel: 345.6 });
  });
  it('Bearbeiten-Seite: ergebnis = Zehntel, ergebnisGanzeRinge = ganz', () => {
    expect(leseErgebnis({ ergebnis: 345.6, ergebnisGanzeRinge: 337 })).toEqual({ ganz: 337, zehntel: 345.6 });
  });
  it('nur ganze Ringe', () => {
    expect(leseErgebnis({ ergebnis: 285 })).toEqual({ ganz: 285, zehntel: null });
    expect(leseErgebnis({ ergebnis: 285, ergebnisGanzeRinge: 285 })).toEqual({ ganz: 285, zehntel: null });
  });
  it('nur Zehntel in ergebnis: ganze Ringe aus den Serien', () => {
    const serien = [{ schuesse: [{ wert: 10.5 }, { wert: 9.8 }] }];
    expect(leseErgebnis({ ergebnis: 20.3, serien })).toEqual({ ganz: 19, zehntel: 20.3 });
  });
  it('nur Zehntel in ergebnis ohne Serien: ganze Ringe unbekannt (nie abrunden)', () => {
    expect(leseErgebnis({ ergebnis: 98.4 })).toEqual({ ganz: 0, zehntel: 98.4 });
    expect(ergebnisText({ ganz: 0, zehntel: 98.4 })).toBe('98,4 (ganze Ringe fehlen)');
  });
  it('ganze Ringe je Schuss: 3 x 10,5 = 30 ganze Ringe, nicht 31', () => {
    const serien = [{ schuesse: [{ wert: 10.5 }, { wert: 10.5 }, { wert: 10.5 }] }];
    expect(ausSerien(serien)).toEqual({ ganz: 30, zehntel: 31.5 });
  });
  it('30 Schuss mit 312,4: ganze Ringe aus den Schüssen, nicht 312', () => {
    const schuesse = Array.from({ length: 30 }, (_, i) => ({ wert: i < 4 ? 10.6 : 10.3 }));
    const w = ausSerien([{ schuesse: schuesse.slice(0, 10) }, { schuesse: schuesse.slice(10, 20) }, { schuesse: schuesse.slice(20) }]);
    expect(w).toEqual({ ganz: 300, zehntel: 310.2 });
  });
  it('Serie nur mit Zehntel-Summe: ganze Ringe unbekannt', () => {
    expect(ausSerien([{ schuesse: [], summe: 104.2 }])).toEqual({ ganz: 0, zehntel: 104.2 });
    expect(ausSerien([{ schuesse: [{ wert: 10.1 }] }, { schuesse: [], summe: 104.2 }])?.ganz).toBe(0);
    // ganze Seriensumme (Disziplin ohne Zehntel) zählt weiter
    expect(ausSerien([{ schuesse: [], summe: 95 }])).toEqual({ ganz: 95, zehntel: null });
  });
  it('Prüfung meldet fehlende ganze Ringe bei reiner Zehntel-Summe', () => {
    expect(pruefeErgebnis({ ganz: 0, zehntel: 312.4 }, 30, 10.9)).toMatch(/ganzen Ringe fehlen/);
  });
  it('unplausible Zehntel (kleiner als ganz) werden verworfen', () => {
    expect(leseErgebnis({ ergebnis: 300, ergebnisZehntel: 120 })).toEqual({ ganz: 300, zehntel: null });
  });
  it('kein Fließkomma-Rauschen', () => {
    expect(leseErgebnis({ ergebnis: 312.20000000000005, ergebnisGanzeRinge: 305 }).zehntel).toBe(312.2);
  });
});

describe('ausSerien', () => {
  it('Einzelschüsse und Serien nur mit Summe gemischt (jede Serie zählt)', () => {
    const serien = [
      { schuesse: [{ wert: 10.2 }, { wert: 9.9 }] },
      { schuesse: [], summe: 95 },
    ];
    expect(ausSerien(serien)).toEqual({ ganz: 19 + 95, zehntel: 115.1 });
  });
  it('leere Serien ergeben nichts', () => {
    expect(ausSerien([{ schuesse: [], summe: 0 }])).toBeNull();
  });
});

describe('bereinigeSerien', () => {
  it('entfernt Platzhalter-Nullen und leere Serien', () => {
    const r = bereinigeSerien([{ schuesse: [{ wert: 10.2 }, { wert: 0 }], summe: 10.2 }, { schuesse: [{ wert: 0 }], summe: 0 }]);
    expect(r).toHaveLength(1);
    expect(r![0].schuesse).toHaveLength(1);
    expect(bereinigeSerien([{ schuesse: [], summe: 0 }])).toBeUndefined();
    expect(bereinigeSerien([{ schuesse: [], summe: 95 }])).toHaveLength(1);
  });
});

describe('Schreiben, Prüfen, Eingabe, Anzeige', () => {
  it('schreibt immer einheitlich', () => {
    expect(schreibeErgebnis({ ganz: 337, zehntel: 345.6 })).toEqual({ ergebnis: 337, ergebnisGanzeRinge: 337, ergebnisZehntel: 345.6 });
    expect(schreibeErgebnis({ ganz: 285, zehntel: null })).toEqual({ ergebnis: 285, ergebnisGanzeRinge: 285, ergebnisZehntel: null });
  });
  it('prüft gegen Schusszahl', () => {
    expect(pruefeErgebnis({ ganz: 385, zehntel: null }, 40)).toBeNull();
    expect(pruefeErgebnis({ ganz: 401, zehntel: null }, 40)).toMatch(/nicht möglich/);
    // ganze Ringe: höchstens 10 je Schuss, auch bei Zehntel-Disziplinen
    expect(pruefeErgebnis({ ganz: 430, zehntel: null }, 40, 10.9)).toMatch(/nicht möglich/);
    expect(pruefeErgebnis({ ganz: 285.5, zehntel: null }, 40)).toMatch(/ohne Komma/);
    expect(pruefeErgebnis({ ganz: 400, zehntel: 435.9 }, 40, 10.9)).toBeNull();
    expect(pruefeErgebnis({ ganz: 0, zehntel: null }, 40)).toMatch(/größer als 0/);
    expect(pruefeErgebnis({ ganz: 385, zehntel: 380 }, 40)).toMatch(/kleiner/);
    expect(pruefeErgebnis({ ganz: 385, zehntel: 422 }, 40)).toMatch(/passt nicht/);
  });
  it('liest Komma und Punkt', () => {
    expect(leseEingabe('98,5')).toBe(98.5);
    expect(leseEingabe('98.5')).toBe(98.5);
    expect(leseEingabe('')).toBeNull();
    expect(leseEingabe('abc')).toBeNull();
  });
  it('deutsche Anzeige', () => {
    expect(zahlDe(337)).toBe('337');
    expect(zahlDe(337.5)).toBe('337,5');
    expect(ergebnisText({ ganz: 337, zehntel: 345.6 })).toBe('337 Ringe (345,6)');
    expect(proSchuss(380, 40)).toBe(9.5);
    expect(proSchuss(380, 0)).toBeNull();
  });
});
