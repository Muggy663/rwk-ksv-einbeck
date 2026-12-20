import { describe, it, expect } from 'vitest';
import { typKuerzel, meldungenCollectionFuerSaison, meldungenCollectionOderFehler, pruefeMannschaftenAenderbar, istSaisonAktiv } from './saison';

describe('typKuerzel', () => {
  it('erkennt alle Schreibweisen', () => {
    expect(typKuerzel('KK')).toBe('kk');
    expect(typKuerzel('KKP')).toBe('kkp');
    expect(typKuerzel('LD')).toBe('ld');
    expect(typKuerzel('Luftdruck')).toBe('ld');
    expect(typKuerzel('Kleinkaliber Pistole')).toBe('kkp');
    expect(typKuerzel('XX')).toBeNull();
    expect(typKuerzel(undefined)).toBeNull();
  });
});

describe('meldungenCollectionFuerSaison', () => {
  it('nimmt das gespeicherte collectionName', () => {
    expect(meldungenCollectionFuerSaison({ collectionName: 'km_meldungen_2027_ld', jahr: 2027, disziplinTyp: 'LD' })).toBe('km_meldungen_2027_ld');
  });
  it('leitet bei älteren Saisons ohne collectionName aus Jahr und Typ ab', () => {
    expect(meldungenCollectionFuerSaison({ jahr: 2026, disziplinTyp: 'KKP' })).toBe('km_meldungen_2026_kkp');
  });
  it('funktioniert für beliebige künftige Jahre ohne Codeänderung', () => {
    expect(meldungenCollectionFuerSaison({ jahr: 2031, disziplinTyp: 'LD' })).toBe('km_meldungen_2031_ld');
    expect(meldungenCollectionFuerSaison({ jahr: 2044, disziplinTyp: 'kk' })).toBe('km_meldungen_2044_kk');
  });
  it('ein unbrauchbares collectionName wird ignoriert (nur das bekannte Muster zählt)', () => {
    expect(meldungenCollectionFuerSaison({ collectionName: 'users', jahr: 2027, disziplinTyp: 'LD' })).toBe('km_meldungen_2027_ld');
  });
  it('rät nie: ohne Jahr oder Typ gibt es null bzw. einen Fehler', () => {
    expect(meldungenCollectionFuerSaison({ disziplinTyp: 'LD' })).toBeNull();
    expect(meldungenCollectionFuerSaison({ jahr: 2027 })).toBeNull();
    expect(meldungenCollectionFuerSaison(null)).toBeNull();
    expect(() => meldungenCollectionOderFehler({ jahr: 2027 })).toThrow(/Jahr oder Disziplin-Typ/);
  });
});

describe('pruefeMannschaftenAenderbar', () => {
  const aktiv = { status: 'aktiv', meldeschluss: '25.12.2026' };
  it('Sportleiter: vor dem Meldeschluss erlaubt, am letzten Tag noch erlaubt', () => {
    expect(pruefeMannschaftenAenderbar(aktiv, { isOrga: false }, new Date('2026-12-19T10:00:00Z')).ok).toBe(true);
    expect(pruefeMannschaftenAenderbar(aktiv, { isOrga: false }, new Date('2026-12-25T22:30:00Z')).ok).toBe(true);
  });
  it('Sportleiter: nach dem Meldeschluss gesperrt', () => {
    const r = pruefeMannschaftenAenderbar(aktiv, { isOrga: false }, new Date('2026-12-26T00:30:00Z'));
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.status).toBe(403); expect(r.error).toMatch(/KM-Orga/); }
  });
  it('Sportleiter: nicht aktive Saison oder fehlende Saison gesperrt', () => {
    expect(pruefeMannschaftenAenderbar({ status: 'archiviert', meldeschluss: '25.12.2030' }, { isOrga: false }).ok).toBe(false);
    expect(pruefeMannschaftenAenderbar(null, { isOrga: false }).ok).toBe(false);
  });
  it('Sportleiter: ungültiger oder unvollständiger Meldeschluss wird nicht als offen behandelt', () => {
    for (const meldeschluss of ['15.12.', '', undefined, '25.12.26', 'bald']) {
      const r = pruefeMannschaftenAenderbar({ status: 'aktiv', meldeschluss }, { isOrga: false }, new Date('2026-12-19T10:00:00Z'));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/Meldeschluss/);
    }
  });
  it('Admin und KM-Orga immer erlaubt', () => {
    expect(pruefeMannschaftenAenderbar({ status: 'archiviert', meldeschluss: '01.01.2020' }, { isOrga: true }).ok).toBe(true);
    expect(pruefeMannschaftenAenderbar(null, { isOrga: true }).ok).toBe(true);
  });
  it('istSaisonAktiv', () => {
    expect(istSaisonAktiv({ status: 'Aktiv' })).toBe(true);
    expect(istSaisonAktiv({ status: 'vorbereitung' })).toBe(false);
  });
});
