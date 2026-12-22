import { describe, it, expect } from 'vitest';
import { ermittleRegelGruppe, normalisiereKlassenname, kanonischerGruppenname } from './mannschaftsregeln';

describe('normalisiereKlassenname', () => {
  it('wandelt Kurzformen in die Klassennamen um', () => {
    expect(normalisiereKlassenname('Jugend m')).toBe('Jugend männl.');
    expect(normalisiereKlassenname('Jugend w')).toBe('Jugend weibl.');
    expect(normalisiereKlassenname('Junioren I m')).toBe('Junioren I männl.');
    expect(normalisiereKlassenname('Juniorinnen II')).toBe('Junioren II weibl.');
  });
  it('lässt vollständige Namen unverändert', () => {
    expect(normalisiereKlassenname('Schüler weibl.')).toBe('Schüler weibl.');
    expect(normalisiereKlassenname('Herren I')).toBe('Herren I');
  });
});

describe('ermittleRegelGruppe', () => {
  it('Luftgewehr Auflage kreisintern: Schüler männlich und weiblich zusammen', () => {
    expect(ermittleRegelGruppe('1.11', 'Schüler weibl.')).toEqual({ art: 'gruppe', name: 'Schüler gemischt' });
    expect(ermittleRegelGruppe('1.11', 'Schüler männl.')).toEqual({ art: 'gruppe', name: 'Schüler gemischt' });
  });
  it('Luftgewehr Auflage: Herren I und Damen I zusammen, Senioren getrennt nach Gruppe', () => {
    expect(ermittleRegelGruppe('1.11', 'Herren I')).toEqual(ermittleRegelGruppe('1.11', 'Damen I'));
    expect(ermittleRegelGruppe('1.11', 'Senioren I männl.')).toEqual(ermittleRegelGruppe('1.11', 'Senioren II weibl.'));
    expect(ermittleRegelGruppe('1.11', 'Senioren I männl.')).not.toEqual(ermittleRegelGruppe('1.11', 'Senioren III männl.'));
  });
  it('Luftgewehr Freihand: Herren I und Damen I getrennt', () => {
    expect(ermittleRegelGruppe('1.10', 'Herren I')).not.toEqual(ermittleRegelGruppe('1.10', 'Damen I'));
  });
  it('Keine Mannschaftswertung bei Blasrohr und Lichtpunktgewehr 11.10', () => {
    expect(ermittleRegelGruppe('12.10', 'Herren I')).toEqual({ art: 'keineMannschaft' });
    expect(ermittleRegelGruppe('11.10', 'Schüler männl.')).toEqual({ art: 'keineMannschaft' });
  });
  it('Klasse ohne Eintrag in den Regeln der Disziplin ist nicht erlaubt', () => {
    expect(ermittleRegelGruppe('2.30', 'Schüler weibl.')).toEqual({ art: 'nichtErlaubt' });
  });
  it('Kurzformen in den Pistolen-Regeln werden erkannt', () => {
    expect(ermittleRegelGruppe('2.40', 'Jugend weibl.')).toEqual({ art: 'gruppe', name: 'Jugend' });
    expect(ermittleRegelGruppe('2.40', 'Junioren II weibl.')).toEqual({ art: 'gruppe', name: 'Juniorinnen' });
  });
  it('Disziplin ohne Regeln liefert keineRegel', () => {
    expect(ermittleRegelGruppe('1.41', 'Herren I')).toEqual({ art: 'keineRegel' });
  });
});

describe('Senioren VI in den Auflage-Mannschaften', () => {
  it.each(['1.11', '2.11'])('%s: Senioren III bis VI (männlich und weiblich) bilden eine Gruppe', (spo) => {
    const klassen = ['Senioren III männl.', 'Senioren III weibl.', 'Senioren IV männl.', 'Senioren V weibl.', 'Senioren VI männl.', 'Senioren VI weibl.'];
    for (const k of klassen) expect(ermittleRegelGruppe(spo, k)).toEqual({ art: 'gruppe', name: 'Senioren III-VI gemischt' });
  });
  it('Senioren VI gehört nicht zu Senioren I-II', () => {
    expect(ermittleRegelGruppe('1.11', 'Senioren VI männl.')).not.toEqual(ermittleRegelGruppe('1.11', 'Senioren II männl.'));
  });
  it('der frühere Gruppenname wird auf den heutigen abgebildet', () => {
    expect(kanonischerGruppenname('Senioren III-V gemischt')).toBe('Senioren III-VI gemischt');
    expect(kanonischerGruppenname('Senioren I-II gemischt')).toBe('Senioren I-II gemischt');
  });
});
