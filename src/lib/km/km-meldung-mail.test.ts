import { describe, it, expect } from 'vitest';
import { baueKmMeldungMail, type KmMeldungMailEintrag } from './km-meldung-mail';

const e = (p: Partial<KmMeldungMailEintrag>): KmMeldungMailEintrag => ({
  schuetzeName: 'Max Muster', vereinName: 'SV A', disziplinName: 'LG', altersklasse: 'Herren I',
  lmTeilnahme: false, vmErgebnis: null, anmerkung: '', ...p,
});

describe('baueKmMeldungMail', () => {
  it('eine Meldung: Betreff mit Name und Disziplin', () => {
    const m = baueKmMeldungMail([e({})], 'sl@verein.de', 2026, new Date('2026-12-08T10:00:00Z'));
    expect(m.betreff).toBe('Neue KM-Meldung: Max Muster - LG');
    expect(m.text).toContain('• Max Muster | LG | Herren I');
    expect(m.text).toContain('Gemeldet von: sl@verein.de');
  });

  it('mehrere Meldungen eines Vereins: eine Mail mit Anzahl, sortiert, Zusatzangaben', () => {
    const m = baueKmMeldungMail([
      e({ schuetzeName: 'Zoe', lmTeilnahme: true, vmErgebnis: 380 }),
      e({ schuetzeName: 'Anna', anmerkung: 'später Start' }),
    ], 'sl@verein.de', 2026);
    expect(m.betreff).toBe('2 neue KM-Meldungen (SV A)');
    expect(m.text.indexOf('Anna')).toBeLessThan(m.text.indexOf('Zoe'));
    expect(m.text).toContain('LM: ja | VM: 380 Ringe');
    expect(m.text).toContain('Anmerkung: später Start');
    expect(m.text).toContain('Anzahl: 2');
  });

  it('mehrere Vereine: Verein steht an jeder Zeile', () => {
    const m = baueKmMeldungMail([e({}), e({ vereinName: 'SV B', schuetzeName: 'Bert' })], 'orga@x.de', 2026);
    expect(m.betreff).toBe('2 neue KM-Meldungen');
    expect(m.text).toContain('(SV B)');
  });
});
