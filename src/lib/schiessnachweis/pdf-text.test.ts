import { describe, it, expect } from 'vitest';
import { bereinigeFuerPdf, formatGeburtsdatum, pdfDateiname, dateinamenTeil, kuerzeText, standardBegleittext, begleitbrief, summeSchuesse, BEGLEITTEXT_MAX } from './pdf-text';
import { berechnePdfZeitraum, imPdfZeitraum } from './pdf-zeitraum';

describe('bereinigeFuerPdf', () => {
  it('ersetzt Gedankenstriche, Anführungszeichen und Auslassungspunkte', () => {
    expect(bereinigeFuerPdf('a – b — c „x“ …')).toBe('a - b - c "x" ...');
  });
  it('behält Umlaute, ß und Latin-1', () => {
    expect(bereinigeFuerPdf('Müller-Größe ·')).toBe('Müller-Größe ·');
  });
  it('streift Akzente außerhalb von Latin-1 ab und entfernt Emojis', () => {
    expect(bereinigeFuerPdf('Łukasz Novák Čech 🎯 ő')).toBe('Lukasz Novák Cech  o');
  });
  it('unbekannte Zeichen werden zu ?', () => {
    expect(bereinigeFuerPdf('名')).toBe('?');
  });
  it('null/undefined sind leer', () => {
    expect(bereinigeFuerPdf(undefined)).toBe('');
  });
});

describe('Datum und Dateiname', () => {
  it('formatiert Geburtsdatum', () => {
    expect(formatGeburtsdatum('1975-03-07')).toBe('07.03.1975');
    expect(formatGeburtsdatum('07.03.1975')).toBe('07.03.1975');
    expect(formatGeburtsdatum('')).toBe('');
  });
  it('Dateiname ist ASCII ohne Leerzeichen und Schrägstriche', () => {
    const n = pdfDateiname('Müller / Meier', 'Jörg Åke', '2025-06-15_2026-06-15');
    expect(n).toBe('Schiessnachweis_Mueller-Meier_Joerg-Ake_2025-06-15-2026-06-15.pdf');
    expect(n).toMatch(/^[A-Za-z0-9_.-]+$/);
    expect(dateinamenTeil('///')).toBe('');
  });
});

describe('Begleittext', () => {
  const daten = { vorname: 'Max', name: 'Muster', vereinsname: 'KSV Einbeck', zeitraum: '01.01.2025 bis 31.12.2025', schiesstage: 1, eintraege: 2, trainings: 2, wettkaempfe: 0, schuesse: 120 };
  it('nennt Schießtage und Zeitraum, ohne Regelmäßigkeitsbehauptung', () => {
    const t = standardBegleittext(daten);
    expect(t).toContain('1 Schießtag');
    expect(t).toContain('01.01.2025 bis 31.12.2025');
    expect(t.toLowerCase()).not.toContain('regelmäßig');
    expect(t.toLowerCase()).not.toContain('gesetzeskonform');
  });
  it('begrenzt die Länge', () => {
    expect(kuerzeText('x'.repeat(2000)).length).toBe(BEGLEITTEXT_MAX);
    const lang = standardBegleittext({ ...daten, disziplinen: Array.from({ length: 80 }, (_, i) => `Disziplin ${i}`) });
    expect(begleitbrief(lang, 'Max', 'Muster').length).toBeLessThanOrEqual(BEGLEITTEXT_MAX);
  });
  it('Brief mit Anrede und Gruß', () => {
    const b = begleitbrief('Text.', 'Max', 'Muster');
    expect(b.startsWith('Sehr geehrte Damen und Herren,')).toBe(true);
    expect(b.endsWith('Max Muster')).toBe(true);
  });
});

describe('summeSchuesse', () => {
  it('ignoriert 0, NaN, negativ und fehlende Werte', () => {
    expect(summeSchuesse([{ schussAnzahl: 60 }, { schussAnzahl: 0 }, { schussAnzahl: NaN }, { schussAnzahl: -5 }, {}, { schussAnzahl: 30 }])).toBe(90);
    expect(summeSchuesse([])).toBe(0);
  });
});

describe('PDF-Zeitraum', () => {
  const jetzt = new Date(2026, 5, 15, 12);
  it('Voreinstellungen', () => {
    expect(berechnePdfZeitraum('12monate', '', '', jetzt)).toMatchObject({ von: '2025-06-15', bis: '2026-06-15', fehler: null });
    expect(berechnePdfZeitraum('18monate', '', '', jetzt).von).toBe('2024-12-15');
    expect(berechnePdfZeitraum('letztes-jahr', '', '', jetzt)).toMatchObject({ von: '2025-01-01', bis: '2025-12-31', label: '01.01.2025 bis 31.12.2025' });
    expect(berechnePdfZeitraum('aktuelles-jahr', '', '', jetzt)).toMatchObject({ von: '2026-01-01', bis: '2026-06-15' });
  });
  it('eigener Zeitraum: Validierung ohne stilles Vertauschen', () => {
    expect(berechnePdfZeitraum('eigen', '2026-02-01', '2026-01-01', jetzt).fehler).toContain('nach dem Bis-Datum');
    expect(berechnePdfZeitraum('eigen', '', '2026-01-01', jetzt).fehler).toBeTruthy();
    expect(berechnePdfZeitraum('eigen', '2026-01-01', '2026-02-01', jetzt).fehler).toBeNull();
  });
  it('filtert inklusive Grenzen und liefert bei Fehler nichts', () => {
    const e = [{ datum: new Date(2026, 0, 1, 12) }, { datum: new Date(2026, 1, 1, 12) }, { datum: new Date(2026, 1, 2, 12) }];
    expect(imPdfZeitraum(e, berechnePdfZeitraum('eigen', '2026-01-01', '2026-02-01', jetzt))).toHaveLength(2);
    expect(imPdfZeitraum(e, berechnePdfZeitraum('eigen', '2026-03-01', '2026-02-01', jetzt))).toHaveLength(0);
  });
});
