import { describe, it, expect } from 'vitest';
import { mannschaftsGruppe, passtZurMannschaft, ermittleKandidaten } from './mannschaft-bearbeiten';

describe('Mannschaftsgruppe wie beim Generator', () => {
  it('Luftgewehr Auflage: Senioren I und II, männlich und weiblich, bilden eine Gruppe', () => {
    expect(mannschaftsGruppe('1.11', 'Senioren I männl.')).toBe(mannschaftsGruppe('1.11', 'Senioren II weibl.'));
    expect(mannschaftsGruppe('1.11', 'Senioren I männl.')).not.toBe(mannschaftsGruppe('1.11', 'Senioren III männl.'));
  });
  it('Disziplin ohne Regel: nur dieselbe Einzelklasse', () => {
    expect(mannschaftsGruppe('99.99', 'Herren I')).toBe('Herren I');
  });
});

describe('passtZurMannschaft', () => {
  it('ohne Teammitglieder oder ohne Klasse wird nicht blockiert', () => {
    expect(passtZurMannschaft('1.11', [], 'Senioren I männl.')).toBe(true);
    expect(passtZurMannschaft('1.11', ['Unbekannt'], 'Senioren I männl.')).toBe(true);
    expect(passtZurMannschaft('1.11', ['Senioren I männl.'], 'Unbekannt')).toBe(true);
  });
  it('gemischte Senioren I/II passen zusammen (früher von der Oberfläche abgelehnt)', () => {
    expect(passtZurMannschaft('1.11', ['Senioren I männl.', 'Senioren II männl.'], 'Senioren II weibl.')).toBe(true);
  });
  it('andere Gruppe wird abgelehnt', () => {
    expect(passtZurMannschaft('1.11', ['Senioren I männl.', 'Senioren II männl.'], 'Senioren IV männl.')).toBe(false);
  });
});

describe('ermittleKandidaten', () => {
  const schuetzen = [
    { id: 'a', verein: 'v1', klasse: 'Senioren I männl.' },
    { id: 'b', verein: 'v1', klasse: 'Senioren II weibl.' },
    { id: 'c', verein: 'v1', klasse: 'Senioren I männl.' },
    { id: 'd', verein: 'v1', klasse: 'Senioren IV männl.' },
    { id: 'e', verein: 'v2', klasse: 'Senioren I männl.' },
    { id: 'f', verein: 'v1', klasse: 'Senioren I männl.' },
  ];
  const meldungen = ['a', 'b', 'c', 'd', 'e'].map(id => ({ schuetzeId: id, disziplinId: 'D1' }));
  const mannschaft = { id: 'T1', vereinId: 'v1', disziplinId: 'D1', schuetzenIds: ['a', 'b'] };
  const basis = {
    mannschaft, schuetzen, meldungen, spoNummer: '1.11',
    klasseVon: (s: typeof schuetzen[number]) => s.klasse, vereinVon: (s: typeof schuetzen[number]) => s.verein,
  };

  it('bietet freie, gemeldete Schützen des eigenen Vereins an, getrennt nach Regel', () => {
    const k = ermittleKandidaten({ ...basis, mannschaften: [mannschaft] });
    expect(k.passend.map(s => s.id)).toEqual(['c']);
    expect(k.andereKlasse.map(s => s.id)).toEqual(['d']);
  });
  it('Schütze in anderer Mannschaft derselben Disziplin wird nicht angeboten', () => {
    const k = ermittleKandidaten({ ...basis, mannschaften: [mannschaft, { id: 'T2', disziplinId: 'D1', schuetzenIds: ['c'] }] });
    expect(k.passend).toEqual([]);
  });
  it('in anderer Disziplin darf er sein', () => {
    const k = ermittleKandidaten({ ...basis, mannschaften: [mannschaft, { id: 'T2', disziplinId: 'D2', schuetzenIds: ['c'] }] });
    expect(k.passend.map(s => s.id)).toEqual(['c']);
  });
  it('ein gerade entfernter Schütze wird wieder angeboten', () => {
    const ohneA = { ...mannschaft, schuetzenIds: ['b'] };
    const k = ermittleKandidaten({ ...basis, mannschaft: ohneA, mannschaften: [ohneA] });
    expect(k.passend.map(s => s.id)).toContain('a');
  });
  it('ohne Meldung oder aus anderem Verein: nicht angeboten', () => {
    const k = ermittleKandidaten({ ...basis, mannschaften: [mannschaft] });
    const ids = [...k.passend, ...k.andereKlasse].map(s => s.id);
    expect(ids).not.toContain('e');
    expect(ids).not.toContain('f');
  });
});
