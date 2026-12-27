// src/lib/km/startliste-pdf-tabelle.ts
// Gemeinsame Tabellen-Einstellungen für die Startlisten-PDFs (beim Erstellen im Startlisten-Tool und
// bei den gespeicherten Startlisten). Ziel: jede Zeile ist einzeilig und gleich hoch.
// Die Spaltenbreiten sind nach den längsten echten Texten gewählt (Stand 27.12.2026):
// Verein bis 31 Zeichen, Altersklasse bis 19, Vorname bis 20, Nachname bis 17 Zeichen.
// Passt ein Eintrag trotzdem nicht, wird nur dieser Eintrag kleiner geschrieben (nie abgeschnitten,
// solange die Mindestgröße reicht).

/** Spalten: Stand, Mitgl.-Nr., Name, Vorname, Verein, Disz., WKl, E/M, LM. Summe 190 mm (A4 hoch, 10 mm Rand). */
export const STARTLISTE_SPALTENBREITEN_MM = [11, 23, 27, 25, 41, 12, 29, 11, 11] as const;

export const STARTLISTE_KOPF = ['Stand', 'Mitgl.-Nr.', 'Name', 'Vorname', 'Verein', 'Disz.', 'WKl', 'E/M', 'LM'];

/** Innenabstand links und rechts je Zelle in mm (muss zu cellPadding der Tabelle passen). */
export const STARTLISTE_ZELLE_POLSTER_MM = 1.5;

/**
 * Schriftgröße, mit der ein Text in die verfügbare Breite passt.
 * @param breiteBei1pt Textbreite in mm bei Schriftgröße 1 pt
 * @param verfuegbarMm verfügbare Breite in mm
 * @param grundgroesse gewünschte Schriftgröße in pt
 * @param mindestgroesse kleinste erlaubte Schriftgröße in pt
 */
export function passendeSchriftgroesse(breiteBei1pt: number, verfuegbarMm: number, grundgroesse: number, mindestgroesse: number): number {
  if (!(breiteBei1pt > 0) || !(verfuegbarMm > 0)) return grundgroesse;
  if (breiteBei1pt * grundgroesse <= verfuegbarMm) return grundgroesse;
  // Auf 0,1 pt abrunden, damit der Text sicher passt
  const passend = Math.floor((verfuegbarMm / breiteBei1pt) * 10) / 10;
  return Math.max(mindestgroesse, Math.min(grundgroesse, passend));
}

interface PdfDoc {
  getStringUnitWidth(text: string): number;
  setFont(name: string, style?: string): unknown;
  getFont(): { fontName: string; fontStyle: string };
  internal: { scaleFactor: number };
}

/**
 * didParseCell-Hilfe für jspdf-autotable: verkleinert die Schrift einer Textzelle, bis sie in eine Zeile passt.
 * Muss VOR eigenen Farb-/Stil-Anpassungen aufgerufen werden, die fontStyle ändern, oder danach mit
 * dem endgültigen fontStyle.
 */
export function zelleEinzeilig(doc: PdfDoc, data: any, mindestgroesse = 6): void {
  const text = Array.isArray(data.cell.text) ? data.cell.text.join(' ') : String(data.cell.raw ?? '');
  if (!text) return;
  const breite = STARTLISTE_SPALTENBREITEN_MM[data.column.index];
  if (!breite) return;
  const grund = Number(data.cell.styles.fontSize) || 9;
  const vorher = doc.getFont();
  doc.setFont('helvetica', data.cell.styles.fontStyle || 'normal');
  // getStringUnitWidth: Breite in "Einheiten je Schriftgröße"; mm = Einheit * pt / scaleFactor
  const breiteBei1pt = doc.getStringUnitWidth(text) / doc.internal.scaleFactor;
  doc.setFont(vorher.fontName, vorher.fontStyle);
  const groesse = passendeSchriftgroesse(breiteBei1pt, breite - 2 * STARTLISTE_ZELLE_POLSTER_MM - 0.3, grund, mindestgroesse);
  data.cell.styles.fontSize = groesse;
  // Sicherheitsnetz: nie umbrechen. Reicht selbst die Mindestgröße nicht, wird gekürzt (…).
  data.cell.styles.overflow = 'ellipsize';
}
