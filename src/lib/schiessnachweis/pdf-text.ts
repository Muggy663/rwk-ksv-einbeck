// Textbausteine und Bereinigung für den PDF-Nachweis (ohne jsPDF, testbar).

/** Maximale Länge des Begleittexts (Zeichen). */
export const BEGLEITTEXT_MAX = 900;

const ERSATZ: Record<string, string> = {
  '\u2013': '-', '\u2014': '-', '\u2010': '-', '\u2011': '-', '\u2212': '-',
  '\u2018': "'", '\u2019': "'", '\u201A': "'", '\u201B': "'",
  '\u201C': '"', '\u201D': '"', '\u201E': '"', '\u201F': '"',
  '\u2026': '...', '\u2022': '-', '\u2192': '->', '\u20AC': 'EUR',
  '\u00A0': ' ', '\u202F': ' ', '\u2009': ' ', '\u200B': '', '\uFEFF': '',
  '\u0141': 'L', '\u0142': 'l', '\u0110': 'D', '\u0111': 'd', '\u0131': 'i',
  '\u0150': 'O', '\u0151': 'o', '\u0170': 'U', '\u0171': 'u', '\u1E9E': 'SS',
};

/**
 * Ersetzt Zeichen außerhalb von Latin-1 durch sichere Entsprechungen (jsPDF-Helvetica kennt nur Latin-1).
 * Emojis und Unbekanntes werden entfernt bzw. zu "?", damit nichts als Kauderwelsch erscheint.
 */
export function bereinigeFuerPdf(text: unknown): string {
  const s = String(text ?? '');
  let aus = '';
  for (const zeichen of Array.from(s)) {
    if (ERSATZ[zeichen] !== undefined) {
      aus += ERSATZ[zeichen];
      continue;
    }
    const code = zeichen.codePointAt(0) as number;
    if (zeichen === '\n' || zeichen === '\t' || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      aus += zeichen === '\t' ? ' ' : zeichen;
      continue;
    }
    if (code < 0x20 || (code >= 0x7f && code < 0xa0)) continue; // Steuerzeichen
    // Akzente abstreifen (č -> c, ő -> o ...)
    const basis = zeichen.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (basis !== zeichen && /^[\x20-\x7E\xA0-\xFF]+$/.test(basis)) {
      aus += basis;
      continue;
    }
    if (code >= 0x1f000 || (code >= 0x2600 && code <= 0x27bf) || (code >= 0xfe00 && code <= 0xfe0f) || code === 0x200d) continue; // Emojis
    aus += '?';
  }
  return aus;
}

/** Geburtsdatum aus Datumsfeld ("JJJJ-MM-TT") als "TT.MM.JJJJ"; bereits deutsche Eingaben bleiben erhalten. */
export function formatGeburtsdatum(wert: string | null | undefined): string {
  const t = String(wert ?? '').trim();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  return t;
}

const UMLAUTE: Record<string, string> = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'Ä': 'Ae', 'Ö': 'Oe', 'Ü': 'Ue', 'ß': 'ss' };

/** ASCII-Teil für Dateinamen: keine Leerzeichen, Schrägstriche oder Sonderzeichen. */
export function dateinamenTeil(text: string): string {
  return String(text ?? '')
    .replace(/[äöüÄÖÜß]/g, c => UMLAUTE[c])
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function pdfDateiname(name: string, vorname: string, zeitraumKuerzel: string): string {
  const teile = ['Schiessnachweis', dateinamenTeil(name), dateinamenTeil(vorname), dateinamenTeil(zeitraumKuerzel)].filter(Boolean);
  return `${teile.join('_')}.pdf`;
}

export function kuerzeText(text: string, max = BEGLEITTEXT_MAX): string {
  const t = String(text ?? '');
  if (t.length <= max) return t;
  return t.slice(0, max - 1).trimEnd() + '…';
}

export interface BegleittextDaten {
  vorname: string;
  name: string;
  vereinsname?: string;
  zeitraum: string;
  schiesstage: number;
  eintraege: number;
  trainings: number;
  wettkaempfe: number;
  schuesse: number;
  disziplinen?: string[];
}

/** Sachlicher Standardtext (ohne Behauptungen über Regelmäßigkeit oder Rechtmäßigkeit). Nur der Textkörper. */
export function standardBegleittext(d: BegleittextDaten): string {
  const tage = `${d.schiesstage} ${d.schiesstage === 1 ? 'Schießtag' : 'Schießtage'}`;
  const verein = d.vereinsname?.trim() ? ` (Verein: ${d.vereinsname.trim()})` : '';
  const teile = [
    `hiermit lege ich meinen Schießnachweis${verein} für den Zeitraum ${d.zeitraum} vor.`,
    `In diesem Zeitraum sind ${tage} mit ${d.eintraege} ${d.eintraege === 1 ? 'Eintrag' : 'Einträgen'} dokumentiert (${d.trainings} Training, ${d.wettkaempfe} Wettkampf) und insgesamt ${d.schuesse} Schüsse.`,
  ];
  const disz = (d.disziplinen ?? []).filter(Boolean);
  if (disz.length > 0) teile.push(`Disziplinen: ${disz.join(', ')}.`);
  teile.push('Die Einzelheiten ergeben sich aus der nachfolgenden Aufstellung.');
  return kuerzeText(teile.join(' '), BEGLEITTEXT_MAX - 120);
}

/** Setzt Anrede und Gruß um den Textkörper. */
export function begleitbrief(koerper: string, vorname: string, name: string): string {
  const absender = [vorname, name].map(s => s.trim()).filter(Boolean).join(' ');
  return kuerzeText(`Sehr geehrte Damen und Herren,\n\n${koerper.trim()}\n\nMit freundlichen Grüßen${absender ? `\n${absender}` : ''}`, BEGLEITTEXT_MAX);
}

/** Summe der Schüsse; ungültige Werte (0, NaN, negativ, undefined) zählen als 0. */
export function summeSchuesse(eintraege: Array<{ schussAnzahl?: unknown }>): number {
  return eintraege.reduce((s, e) => {
    const n = e.schussAnzahl;
    return s + (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
  }, 0);
}
