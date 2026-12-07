import { describe, it, expect, vi } from 'vitest';
import { mitWiederholung, mitZeitlimit, istWiederholbar, ZeitlimitFehler } from './retry';

const schnell = { wartezeitenMs: [0], zeitlimitMs: 50 };

describe('istWiederholbar', () => {
  it('Netzwerk- und unbekannte Fehler: ja', () => {
    expect(istWiederholbar(new Error('Failed to fetch'))).toBe(true);
    expect(istWiederholbar({ code: 'unavailable' })).toBe(true);
    expect(istWiederholbar({ code: 'firestore/deadline-exceeded' })).toBe(true);
    expect(istWiederholbar(new ZeitlimitFehler(1000))).toBe(true);
  });
  it('Rechte- und Abfragefehler: nein', () => {
    expect(istWiederholbar({ code: 'permission-denied' })).toBe(false);
    expect(istWiederholbar({ code: 'firestore/failed-precondition' })).toBe(false);
    expect(istWiederholbar({ code: 'invalid-argument' })).toBe(false);
  });
});

describe('mitZeitlimit', () => {
  it('liefert das Ergebnis, wenn rechtzeitig fertig', async () => {
    await expect(mitZeitlimit(Promise.resolve(7), 50)).resolves.toBe(7);
  });
  it('bricht ab, wenn die Promise hängt', async () => {
    await expect(mitZeitlimit(new Promise(() => {}), 10)).rejects.toBeInstanceOf(ZeitlimitFehler);
  });
});

describe('mitWiederholung', () => {
  it('gibt beim ersten Erfolg sofort zurück', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    await expect(mitWiederholung(fn, schnell)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('wiederholt nach einem Fehler und meldet den neuen Versuch', async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error('netz')).mockResolvedValue('ok');
    const onWiederholung = vi.fn();
    await expect(mitWiederholung(fn, { ...schnell, onWiederholung })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(onWiederholung).toHaveBeenCalledWith(2, 3, expect.any(Error));
  });
  it('wiederholt, wenn ein Versuch hängt', async () => {
    const fn = vi.fn().mockImplementationOnce(() => new Promise(() => {})).mockResolvedValue('ok');
    await expect(mitWiederholung(fn, schnell)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('wirft nach dem letzten Versuch den Fehler', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('immer kaputt'));
    await expect(mitWiederholung(fn, schnell)).rejects.toThrow('immer kaputt');
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('wiederholt nicht bei Rechtefehlern', async () => {
    const fn = vi.fn().mockRejectedValue({ code: 'permission-denied' });
    await expect(mitWiederholung(fn, schnell)).rejects.toEqual({ code: 'permission-denied' });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
