import { describe, it, expect } from 'vitest';
import { normalisiereVmErgebnis, groessteSchusszahl } from './vm-normalisieren';

describe('normalisiereVmErgebnis', () => {
  it('leer ergibt kein VM-Ergebnis', () => {
    for (const leer of [null, undefined, '', { ringe: '' }, { ringe: null }, { datum: '2030-01-01' }]) {
      expect(normalisiereVmErgebnis(leer, 40)).toEqual({ ok: true, wert: null });
    }
  });

  it('wandelt Komma und Punkt in eine Zahl mit einer Nachkommastelle', () => {
    expect(normalisiereVmErgebnis('387,5', 40)).toMatchObject({ ok: true, wert: { ringe: 387.5 } });
    expect(normalisiereVmErgebnis({ ringe: '387.5' }, 40)).toMatchObject({ ok: true, wert: { ringe: 387.5 } });
    expect(normalisiereVmErgebnis({ ringe: '387.54' }, 40)).toMatchObject({ ok: false });
    expect(normalisiereVmErgebnis(380, 40)).toMatchObject({ ok: true, wert: { ringe: 380 } });
  });

  it('behält das alte Format {ringe, datum, bemerkung} bei und kürzt die Bemerkung auf 500 Zeichen', () => {
    const r = normalisiereVmErgebnis({ ringe: 350, datum: '2030-05-01T00:00:00.000Z', bemerkung: 'x'.repeat(900) }, 40);
    expect(r.ok).toBe(true);
    if (r.ok && r.wert) {
      expect(r.wert.ringe).toBe(350);
      expect(r.wert.datum).toBe('2030-05-01T00:00:00.000Z');
      expect(r.wert.bemerkung).toHaveLength(500);
    }
  });

  it('erzwingt die Bemerkung als Text', () => {
    const r = normalisiereVmErgebnis({ ringe: 300, bemerkung: { boese: true } }, 40);
    expect(r).toMatchObject({ ok: true, wert: { ringe: 300, bemerkung: '' } });
  });

  it('lehnt ungültige Eingaben ab', () => {
    for (const falsch of ['abc', '38,7,5', -5, 0, '1e3', [1], true]) {
      expect(normalisiereVmErgebnis(falsch, 40)).toEqual({ ok: false, error: 'Das VM-Ergebnis ist keine gültige Zahl.' });
    }
  });

  it('prüft die Obergrenze aus der Schusszahl', () => {
    expect(normalisiereVmErgebnis('436', 40)).toMatchObject({ ok: true });
    expect(normalisiereVmErgebnis('437', 40)).toMatchObject({ ok: false });
  });
});

describe('groessteSchusszahl', () => {
  it('nimmt die größte Schusszahl', () => {
    expect(groessteSchusszahl({ schusszahlen: [{ schusszahl: 30 }, { schusszahl: 60 }, { schusszahl: 40 }] })).toBe(60);
  });
  it('liefert null ohne Angaben', () => {
    expect(groessteSchusszahl(null)).toBeNull();
    expect(groessteSchusszahl({})).toBeNull();
    expect(groessteSchusszahl({ schusszahlen: [{ schusszahl: 'x' }] })).toBeNull();
  });
});