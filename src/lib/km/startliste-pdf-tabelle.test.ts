import { describe, it, expect } from 'vitest';
import { jsPDF } from 'jspdf';
import { passendeSchriftgroesse, zelleEinzeilig, STARTLISTE_SPALTENBREITEN_MM, STARTLISTE_ZELLE_POLSTER_MM } from './startliste-pdf-tabelle';

describe('passendeSchriftgroesse', () => {
  it('behält die Grundgröße, wenn der Text passt', () => {
    expect(passendeSchriftgroesse(2, 20, 9, 6)).toBe(9);
  });
  it('verkleinert, bis der Text passt', () => {
    const g = passendeSchriftgroesse(4, 30, 9, 6);
    expect(g).toBeLessThan(9);
    expect(4 * g).toBeLessThanOrEqual(30);
  });
  it('geht nicht unter die Mindestgröße', () => {
    expect(passendeSchriftgroesse(10, 30, 9, 6)).toBe(6);
  });
});

describe('Spalten', () => {
  it('ergeben zusammen 190 mm (A4 hoch mit 10 mm Rand)', () => {
    expect(STARTLISTE_SPALTENBREITEN_MM.reduce((a, b) => a + b, 0)).toBe(190);
  });
});

describe('zelleEinzeilig mit echten jsPDF-Maßen', () => {
  const doc = new jsPDF();
  const zelle = (spalte: number, text: string, fontStyle = 'normal') => {
    const data = { column: { index: spalte }, cell: { raw: text, text: [text], styles: { fontSize: 9, fontStyle } as any } };
    zelleEinzeilig(doc as any, data);
    return data.cell.styles;
  };
  const passt = (spalte: number, text: string, groesse: number, stil = 'normal') => {
    doc.setFont('helvetica', stil);
    const mm = doc.getStringUnitWidth(text) * groesse / doc.internal.scaleFactor;
    return mm <= STARTLISTE_SPALTENBREITEN_MM[spalte] - 2 * STARTLISTE_ZELLE_POLSTER_MM;
  };

  // Längste echte Texte aus der Datenbank (Stand 27.12.2026)
  const faelle: Array<[number, string, string?]> = [
    [4, 'SSC Avendshausen e.V.'],
    [4, 'Schießsportgemeinschaft Einbeck'],
    [6, 'Schüler II weiblich'],
    [6, 'Senioren III männl.'],
    [2, 'Mustermann-Schulz', 'bold'],
    [3, 'Anna-Katharina Luise'],
  ];
  for (const [spalte, text, stil] of faelle) {
    it(`"${text}" passt einzeilig`, () => {
      const s = zelle(spalte, text, stil);
      expect(s.overflow).toBe('ellipsize');
      expect(s.fontSize).toBeGreaterThanOrEqual(6);
      expect(passt(spalte, text, s.fontSize, stil)).toBe(true);
    });
  }

  it('lässt kurze Texte in Grundgröße', () => {
    expect(zelle(4, 'SV Einbeck').fontSize).toBe(9);
  });
});
