// src/lib/km/startliste-pdf.ts
// EIN PDF-Layout für alle KM-Startlisten: beim Erstellen im Startlisten-Tool und bei den gespeicherten
// Startlisten. Beide Seiten rufen nur diese Funktion auf, damit die PDFs immer gleich aussehen.
import { logWarn } from '@/lib/utils/secure-logger';
import { STARTLISTE_KOPF, STARTLISTE_SPALTENBREITEN_MM, STARTLISTE_ZELLE_POLSTER_MM, zelleEinzeilig } from './startliste-pdf-tabelle';

export interface StartlistenStarter {
  name?: string;
  schuetzeName?: string;
  verein?: string;
  disziplin?: string;
  altersklasse?: string;
  stand?: string | number;
  startzeit?: string;
  schuetzeId?: string;
  [key: string]: unknown;
}

export interface StartlistenPdfEingabe {
  starter: StartlistenStarter[];
  /** Saisonjahr für den Titel, z. B. 2027 */
  jahr: string | number;
  /** Wettkampfdatum "JJJJ-MM-TT" */
  datum?: string;
  austragungsort?: string;
  /** Schießzeit pro Durchgang in Minuten */
  durchgang?: string | number;
  /** Startzeit für Starter ohne eigene Startzeit */
  standardStartzeit?: string;
  disziplinen?: string[];
  meldungen: Array<{ schuetzeId?: string; name?: string; disziplin?: string; lmTeilnahme?: boolean; altersklasse?: string }>;
  schuetzen: Array<{ id: string; name?: string; firstName?: string; lastName?: string; mitgliedsnummer?: string | number }>;
  mannschaften: Array<{ schuetzenIds?: string[] }>;
  disziplinenListe: Array<{ name?: string; spoNummer?: string }>;
}

const FARBE_PRIMAER: [number, number, number] = [27, 54, 93];
const FARBE_TEXT: [number, number, number] = [30, 41, 59];
const FARBE_ZEBRA: [number, number, number] = [243, 246, 251];
const FARBE_STAND: [number, number, number] = [226, 234, 247];
const FARBE_LINIE: [number, number, number] = [203, 213, 225];

/** Mitgliedsnummer im Format 08-XXX-XXX (wie bisher). */
export function formatiereMitgliedsnummer(nr: string | number | undefined | null): string {
  const s = nr === undefined || nr === null ? '' : String(nr);
  if (s.length < 7) return '08-000-0000';
  return `08-${s.substring(1, 4).padStart(3, '0')}-${s.substring(4).padStart(3, '0')}`;
}

/** Stand als Zahl zum Sortieren; fehlend oder ungültig ("N/A") kommt ans Ende. */
export function standZahl(stand: unknown): number {
  const n = parseInt(String(stand ?? ''), 10);
  return Number.isFinite(n) ? n : 9999;
}

/** Startzeit "H:MM" oder "HH:MM" in Minuten, damit 9:30 vor 14:00 kommt (Textvergleich sortiert falsch). */
export function startzeitMinuten(zeit: string): number {
  const m = String(zeit || '').match(/^(\d{1,2})[:.](\d{2})/);
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : Number.MAX_SAFE_INTEGER;
}

/** Dateiname mit Wettkampfdatum, ohne Sonderzeichen. */
export function startlistenDateiname(datum?: string): string {
  const roh = datum && !Number.isNaN(new Date(datum).getTime()) ? new Date(datum).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
  return `Startliste_KM_${roh.replace(/[^0-9-]/g, '')}.pdf`;
}

async function ladeLogo(): Promise<string> {
  try {
    const blob = await (await fetch('/images/logo2.png')).blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    logWarn('Logo konnte nicht geladen werden:', { data: error });
    return '';
  }
}

export async function erstelleStartlistenPdf(e: StartlistenPdfEingabe): Promise<{ doc: any; fileName: string }> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  const logo = await ladeLogo();
  const bild = (x: number, y: number, b: number, h: number) => {
    if (!logo) return;
    try { doc.addImage(logo, 'PNG', x, y, b, h); } catch { logWarn('Logo konnte nicht eingefügt werden'); }
  };

  const nameVon = (s: StartlistenStarter) => String(s.name || s.schuetzeName || '');
  type Schuetze = StartlistenPdfEingabe['schuetzen'][number];
  const schuetzeNachId = new Map<string, Schuetze>();
  const schuetzeNachName: Record<string, Schuetze> = {};
  for (const s of e.schuetzen) {
    if (s.id) schuetzeNachId.set(s.id, s);
    const voll = s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim();
    if (voll && !schuetzeNachName[voll]) schuetzeNachName[voll] = s;
  }
  // Über die Schützen-ID zuordnen (eindeutig auch bei gleichen Namen), nur ohne ID über den Namen
  const schuetzeFuer = (s: StartlistenStarter): Schuetze | undefined =>
    (s.schuetzeId ? schuetzeNachId.get(s.schuetzeId) : undefined) || schuetzeNachName[nameVon(s)];
  const mannschaftsIds = new Set<string>();
  for (const m of e.mannschaften) for (const id of m.schuetzenIds || []) mannschaftsIds.add(id);

  // ---------- Titelseite ----------
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('KREISSCHÜTZENVERBAND', pageWidth / 2, 40, { align: 'center' });
  doc.text('EINBECK e.V.', pageWidth / 2, 55, { align: 'center' });
  bild(pageWidth / 2 - 25, 70, 50, 50);
  doc.setFontSize(20);
  doc.text(`Kreisverbandsmeisterschaft ${e.jahr}`, pageWidth / 2, 140, { align: 'center' });
  doc.setFontSize(18);
  doc.text('Startlisten', pageWidth / 2, 160, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  // Eine Disziplin pro Zeile, damit nichts über den Seitenrand läuft
  const disziplinZeilen = e.disziplinen && e.disziplinen.length > 0 ? e.disziplinen : ['Alle Disziplinen'];
  const zeilenAbstand = disziplinZeilen.length > 8 ? 7 : 9;
  doc.setFontSize(disziplinZeilen.length > 8 ? 13 : 16);
  disziplinZeilen.forEach((zeile, i) => doc.text(zeile, pageWidth / 2, 190 + i * zeilenAbstand, { align: 'center', maxWidth: pageWidth - 30 }));

  // ---------- Startlisten-Seiten ----------
  const nachStartzeit: Record<string, StartlistenStarter[]> = {};
  for (const s of e.starter) {
    const zeit = s.startzeit || e.standardStartzeit || '14:00';
    (nachStartzeit[zeit] ||= []).push(s);
  }
  const datumText = e.datum && !Number.isNaN(new Date(e.datum).getTime())
    ? new Date(e.datum).toLocaleDateString('de-DE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
    : 'Datum nicht angegeben';
  const ort = e.austragungsort || 'ESG Einbeck';
  const durchgang = e.durchgang || 50;

  const seitenMitKopf = new Set<number>();
  const zeichneSeitenkopf = () => {
    const seite = doc.getNumberOfPages();
    if (seitenMitKopf.has(seite)) return;
    seitenMitKopf.add(seite);
    bild(10, 8, 20, 20);
    doc.setTextColor(...FARBE_PRIMAER);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('KREISSCHÜTZENVERBAND EINBECK e.V.', 34, 16);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Kreisschießsportleiterin', 34, 22);
    doc.setDrawColor(...FARBE_PRIMAER);
    doc.setLineWidth(0.6);
    doc.line(10, 30, pageWidth - 10, 30);
    doc.setTextColor(0, 0, 0);
  };
  const zeichneStartBand = (y: number, nummer: number, zeit: string, anzahl: number) => {
    doc.setFillColor(...FARBE_PRIMAER);
    doc.roundedRect(10, y, pageWidth - 20, 16, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Start ${nummer}  ·  ${zeit} Uhr`, 14, y + 6.6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`${datumText}  ·  Schützenhaus ${ort}  ·  Schießzeit pro Durchgang ${durchgang} Minuten`, 14, y + 12.4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(`${anzahl} Starter`, pageWidth - 14, y + 9.6, { align: 'right' });
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
  };

  let startNummer = 1;
  let ersterStart = true;
  let y = 38;
  for (const [zeit, gruppe] of Object.entries(nachStartzeit).sort(([a], [b]) => startzeitMinuten(a) - startzeitMinuten(b) || a.localeCompare(b))) {
    if (ersterStart) { doc.addPage(); ersterStart = false; zeichneSeitenkopf(); y = 38; }
    else if (y > pageHeight - 80) { doc.addPage(); zeichneSeitenkopf(); y = 38; }
    else y += 10;
    zeichneStartBand(y, startNummer, zeit, gruppe.length);
    y += 21;
    startNummer++;

    const sortiert = [...gruppe].sort((a, b) => {
      const sa = standZahl(a.stand), sb = standZahl(b.stand);
      if (sa !== sb) return sa - sb;
      return nameVon(a).localeCompare(nameVon(b));
    });
    const zeilen = sortiert.map((s) => {
      const name = nameVon(s);
      const schuetze = schuetzeFuer(s);
      // Vor- und Nachname aus den Stammdaten (Doppelnamen bleiben richtig), sonst aus dem Namen
      const teile = name.split(' ');
      const nachname = schuetze?.lastName || teile[teile.length - 1];
      const vorname = schuetze?.lastName ? (schuetze.firstName || '') : teile.slice(0, -1).join(' ');
      const id = schuetze?.id || s.schuetzeId;
      const istMannschaft = !!id && mannschaftsIds.has(id);
      const meldung =
        (id ? e.meldungen.find(m => m.schuetzeId === id && m.disziplin === s.disziplin) : undefined) ||
        e.meldungen.find(m => !m.schuetzeId && m.name === name && m.disziplin === s.disziplin) ||
        (!id ? e.meldungen.find(m => m.name === name && m.disziplin === s.disziplin) : undefined);
      // Altersklasse aus der Meldung (Single Source of Truth), sonst aus der Startliste
      const klasse = meldung?.altersklasse || s.altersklasse || 'Unbekannt';
      const spo = e.disziplinenListe.find(d => d.name === s.disziplin)?.spoNummer || '-';
      return [
        String(s.stand || 'N/A'),
        formatiereMitgliedsnummer(schuetze?.mitgliedsnummer),
        nachname,
        vorname,
        String(s.verein || '').replace(/\s+/g, ' ').trim(),
        spo,
        String(klasse),
        istMannschaft ? 'M' : 'E',
        meldung?.lmTeilnahme === true ? 'J' : 'N',
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [STARTLISTE_KOPF],
      body: zeilen,
      theme: 'striped',
      margin: { left: 10, right: 10, top: 38, bottom: 18 },
      styles: {
        fontSize: 8.5,
        cellPadding: { top: 2.6, bottom: 2.6, left: STARTLISTE_ZELLE_POLSTER_MM, right: STARTLISTE_ZELLE_POLSTER_MM },
        textColor: FARBE_TEXT, valign: 'middle', halign: 'left', lineWidth: 0, overflow: 'linebreak',
      },
      headStyles: {
        fillColor: FARBE_PRIMAER, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5,
        cellPadding: { top: 3, bottom: 3, left: STARTLISTE_ZELLE_POLSTER_MM, right: STARTLISTE_ZELLE_POLSTER_MM },
      },
      alternateRowStyles: { fillColor: FARBE_ZEBRA },
      tableLineColor: FARBE_LINIE,
      tableLineWidth: 0.3,
      rowPageBreak: 'avoid',
      columnStyles: {
        0: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[0], halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[1], halign: 'center' },
        2: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[2], fontStyle: 'bold' },
        3: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[3] },
        4: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[4] },
        5: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[5], halign: 'center' },
        6: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[6] },
        7: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[7], halign: 'center' },
        8: { cellWidth: STARTLISTE_SPALTENBREITEN_MM[8], halign: 'center' },
      },
      didParseCell: (data: any) => {
        if (data.section !== 'body') { if (data.section === 'head') zelleEinzeilig(doc, data); return; }
        if (data.column.index === 0) { data.cell.styles.fillColor = FARBE_STAND; data.cell.styles.textColor = FARBE_PRIMAER; }
        if (data.column.index === 7 && data.cell.raw === 'M') { data.cell.styles.fontStyle = 'bold'; data.cell.styles.textColor = FARBE_PRIMAER; }
        if (data.column.index === 8) {
          if (data.cell.raw === 'J') { data.cell.styles.fontStyle = 'bold'; data.cell.styles.textColor = [22, 128, 61]; }
          else data.cell.styles.textColor = [148, 163, 184];
        }
        // Zuletzt, mit dem endgültigen Schriftschnitt: jede Zeile einzeilig
        zelleEinzeilig(doc, data);
      },
      didDrawPage: () => zeichneSeitenkopf(),
    });
    y = (doc as any).lastAutoTable.finalY;
  }

  // ---------- Fußzeile auf jeder Seite ----------
  const seiten = doc.getNumberOfPages();
  for (let i = 1; i <= seiten; i++) {
    doc.setPage(i);
    if (i > 1) {
      doc.setDrawColor(...FARBE_LINIE);
      doc.setLineWidth(0.3);
      doc.line(10, pageHeight - 15, pageWidth - 10, pageHeight - 15);
    }
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(`Erstellt am ${new Date().toLocaleDateString('de-DE')} - Kreisschützenverband Einbeck e.V.`, pageWidth / 2, pageHeight - 10, { align: 'center' });
    doc.text(`Seite ${i} von ${seiten}`, pageWidth - 20, pageHeight - 10, { align: 'right' });
  }
  doc.setTextColor(0, 0, 0);
  return { doc, fileName: startlistenDateiname(e.datum) };
}
