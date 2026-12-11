// Postausgang für den Schießnachweis: Einträge werden ZUERST auf dem Gerät gesichert und dann
// übertragen. Klappt die Übertragung nicht (Schießstand im Keller, schwaches Netz), bleibt der
// Eintrag hier liegen und wird beim nächsten Öffnen bzw. sobald wieder Netz da ist nachgereicht.
// Gleiche Dokument-ID bei jedem Versuch: Wiederholen erzeugt keine Doppel.

export type AusstehendArt = 'neu' | 'aenderung';

export interface AusstehenderEintrag {
  id: string;
  art: AusstehendArt;
  /** Felder des Eintrags; Datumswerte als ISO-Text */
  daten: Record<string, unknown>;
  gesichertAm: number;
}

type Speicher = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const PREFIX = 'rwk:schiessnachweis-ausstehend:';
const DATUMS_FELDER = ['datum', 'createdAt'] as const;

function standardSpeicher(): Speicher | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function ladeAusstehende(uid: string, speicher: Speicher | null = standardSpeicher()): AusstehenderEintrag[] {
  if (!speicher || !uid) return [];
  try {
    const roh = speicher.getItem(PREFIX + uid);
    const liste = roh ? JSON.parse(roh) : [];
    return Array.isArray(liste) ? liste.filter(e => e && typeof e.id === 'string' && e.daten) : [];
  } catch {
    return [];
  }
}

function schreibe(uid: string, liste: AusstehenderEintrag[], speicher: Speicher | null): boolean {
  if (!speicher || !uid) return false;
  try {
    if (liste.length === 0) speicher.removeItem(PREFIX + uid);
    else speicher.setItem(PREFIX + uid, JSON.stringify(liste));
    return true;
  } catch {
    return false;
  }
}

/** Datumswerte für die Ablage in Text umwandeln. */
export function fuerAblage(daten: Record<string, unknown>): Record<string, unknown> {
  const kopie: Record<string, unknown> = { ...daten };
  for (const f of DATUMS_FELDER) {
    const v = kopie[f];
    if (v instanceof Date) kopie[f] = v.toISOString();
  }
  return kopie;
}

/** Datumswerte aus der Ablage zurück in Date (für Firestore und Anzeige). */
export function ausAblage(daten: Record<string, unknown>): Record<string, unknown> {
  const kopie: Record<string, unknown> = { ...daten };
  for (const f of DATUMS_FELDER) {
    const v = kopie[f];
    if (typeof v === 'string') {
      const d = new Date(v);
      if (!isNaN(d.getTime())) kopie[f] = d;
    }
  }
  return kopie;
}

/**
 * Legt einen Eintrag in den Postausgang. Eine Änderung zu einem noch nicht übertragenen
 * neuen Eintrag wird mit ihm zusammengeführt (bleibt "neu").
 * Rückgabe false = Gerätespeicher nicht nutzbar (dann gibt es keine Sicherung).
 */
export function merkeAusstehend(
  uid: string,
  id: string,
  art: AusstehendArt,
  daten: Record<string, unknown>,
  speicher: Speicher | null = standardSpeicher(),
  jetzt: number = Date.now()
): boolean {
  const liste = ladeAusstehende(uid, speicher);
  const vorhanden = liste.find(e => e.id === id);
  const abgelegt = fuerAblage(daten);
  if (vorhanden) {
    vorhanden.daten = { ...vorhanden.daten, ...abgelegt };
    vorhanden.gesichertAm = jetzt;
  } else {
    liste.push({ id, art, daten: abgelegt, gesichertAm: jetzt });
  }
  return schreibe(uid, liste, speicher);
}

/**
 * Entfernt einen Eintrag aus dem Postausgang. Mit nurStand: nur, wenn er seitdem nicht erneut
 * geändert wurde (sonst ginge eine Änderung verloren, die während der Übertragung dazukam).
 */
export function entferneAusstehend(uid: string, id: string, speicher: Speicher | null = standardSpeicher(), nurStand?: number): void {
  const liste = ladeAusstehende(uid, speicher);
  const rest = liste.filter(e => e.id !== id || (nurStand !== undefined && e.gesichertAm !== nurStand));
  if (rest.length !== liste.length) schreibe(uid, rest, speicher);
}
