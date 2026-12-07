// Schritte beim Laden der RWK-Tabellen, für die Statusanzeige ("3 von 7 geladen").

export type SchrittKey = 'runden' | 'saisons' | 'ligen' | 'teams' | 'ergebnisse' | 'ersatz' | 'vereine';
export type SchrittStatus = 'wartet' | 'laedt' | 'wiederholt' | 'fertig' | 'fehler';

export interface LadeSchritt {
  key: SchrittKey;
  label: string;
  status: SchrittStatus;
  /** Bei "wiederholt": aktueller Versuch und Versuche insgesamt */
  versuch?: number;
  versucheGesamt?: number;
}

export const SCHRITTE: ReadonlyArray<{ key: SchrittKey; label: string }> = [
  { key: 'runden', label: 'Anzahl Durchgänge' },
  { key: 'saisons', label: 'Saison' },
  { key: 'ligen', label: 'Ligen' },
  { key: 'teams', label: 'Mannschaften' },
  { key: 'ergebnisse', label: 'Ergebnisse' },
  { key: 'ersatz', label: 'Ersatzschützen' },
  { key: 'vereine', label: 'Vereine' },
];

/** Alle Schritte im Ausgangszustand. */
export function neueSchritte(): LadeSchritt[] {
  return SCHRITTE.map(s => ({ ...s, status: 'wartet' as SchrittStatus }));
}

/** Setzt den Status eines Schritts, ohne die Liste zu verändern. */
export function setzeSchritt(
  schritte: LadeSchritt[],
  key: SchrittKey,
  status: SchrittStatus,
  versuch?: number,
  versucheGesamt?: number
): LadeSchritt[] {
  return schritte.map(s => (s.key === key ? { ...s, status, versuch, versucheGesamt } : s));
}

export function anzahlFertig(schritte: LadeSchritt[]): number {
  return schritte.filter(s => s.status === 'fertig').length;
}
