// Zeitraum-Auswahl für den PDF-Nachweis (rein rechnerisch, testbar).
import { subMonths } from 'date-fns';
import { datumAusEingabe, tagSchluessel } from './datum';

export type PdfZeitraumVoreinstellung = '12monate' | '18monate' | 'letztes-jahr' | 'aktuelles-jahr' | 'eigen';

export const PDF_ZEITRAUM_STANDARD: PdfZeitraumVoreinstellung = '12monate';

export const PDF_ZEITRAUM_OPTIONEN: Array<{ value: PdfZeitraumVoreinstellung; label: string }> = [
  { value: '12monate', label: 'Letzte 12 Monate' },
  { value: '18monate', label: 'Letzte 18 Monate' },
  { value: 'letztes-jahr', label: 'Letztes Kalenderjahr' },
  { value: 'aktuelles-jahr', label: 'Aktuelles Kalenderjahr' },
  { value: 'eigen', label: 'Eigener Zeitraum' },
];

export interface PdfZeitraum {
  /** "JJJJ-MM-TT", inklusive */
  von: string;
  bis: string;
  /** "TT.MM.JJJJ bis TT.MM.JJJJ" (nur ASCII, passt in jede PDF-Schrift) */
  label: string;
  /** Kurzform für den Dateinamen: "2025-06-15_2026-06-15" */
  dateiKuerzel: string;
  /** Fehlermeldung bei ungültigem eigenem Zeitraum */
  fehler: string | null;
}

export function deDatumAusSchluessel(schluessel: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(schluessel) ? `${schluessel.slice(8, 10)}.${schluessel.slice(5, 7)}.${schluessel.slice(0, 4)}` : '';
}

function mittag(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
}

/** Start und Ende der Voreinstellung. Bei "eigen" werden eigenVon/eigenBis ("JJJJ-MM-TT") geprüft. */
export function berechnePdfZeitraum(
  voreinstellung: PdfZeitraumVoreinstellung,
  eigenVon: string,
  eigenBis: string,
  jetzt: Date = new Date(),
): PdfZeitraum {
  const heute = mittag(jetzt);
  let von = '';
  let bis = tagSchluessel(heute);
  let fehler: string | null = null;
  switch (voreinstellung) {
    case '12monate':
      von = tagSchluessel(subMonths(heute, 12));
      break;
    case '18monate':
      von = tagSchluessel(subMonths(heute, 18));
      break;
    case 'letztes-jahr':
      von = `${heute.getFullYear() - 1}-01-01`;
      bis = `${heute.getFullYear() - 1}-12-31`;
      break;
    case 'aktuelles-jahr':
      von = `${heute.getFullYear()}-01-01`;
      break;
    case 'eigen': {
      const a = datumAusEingabe(eigenVon);
      const b = datumAusEingabe(eigenBis);
      von = a ? tagSchluessel(a) : '';
      bis = b ? tagSchluessel(b) : '';
      if (!a || !b) fehler = 'Bitte gib ein Von- und ein Bis-Datum an.';
      else if (von > bis) fehler = 'Das Von-Datum liegt nach dem Bis-Datum. Bitte korrigiere den Zeitraum.';
      break;
    }
  }
  const label = von && bis ? `${deDatumAusSchluessel(von)} bis ${deDatumAusSchluessel(bis)}` : '';
  return { von, bis, label, dateiKuerzel: von && bis ? `${von}_${bis}` : 'Zeitraum', fehler };
}

/** Filtert Einträge nach Tag (inklusive Grenzen). Bei Fehler im Zeitraum: leere Liste. */
export function imPdfZeitraum<T extends { datum: Date }>(eintraege: T[], z: PdfZeitraum): T[] {
  if (z.fehler || !z.von || !z.bis) return [];
  return eintraege.filter(e => {
    const t = tagSchluessel(e.datum);
    return t !== '' && t >= z.von && t <= z.bis;
  });
}
