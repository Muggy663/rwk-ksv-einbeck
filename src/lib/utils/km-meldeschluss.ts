// src/lib/utils/km-meldeschluss.ts
// Zentrale Logik rund um den KM-Meldeschluss.
// Ersetzt die zuvor mehrfach duplizierte Parsing-/Ablauf-/Sortier-Logik,
// damit alle KM-Seiten den Meldeschluss identisch behandeln.

export interface SaisonLike {
  id?: string;
  name?: string;
  jahr?: number;
  meldeschluss?: string; // "01.11.2025" oder "2025-11-01" (nur vollständige Daten)
  disziplinTyp?: string;
  [key: string]: any;
}

/**
 * Zerlegt einen vollständigen Meldeschluss ("TT.MM.JJJJ" oder "JJJJ-MM-TT") in Jahr, Monat, Tag.
 * Gibt null zurück bei unvollständigen Angaben (ohne Jahr, zweistelliges Jahr) und bei
 * Daten, die es nicht gibt (z. B. 31.02.). Es wird nie ein Jahr geraten.
 */
function zerlegeMeldeschluss(text?: string | null): { jahr: number; monat: number; tag: number } | null {
  if (!text || typeof text !== 'string') return null;
  let jahr: number;
  let monat: number;
  let tag: number;
  const iso = text.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    jahr = parseInt(iso[1], 10);
    monat = parseInt(iso[2], 10);
    tag = parseInt(iso[3], 10);
  } else {
    const de = text.trim().match(/^(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})$/);
    if (!de) return null;
    tag = parseInt(de[1], 10);
    monat = parseInt(de[2], 10);
    jahr = parseInt(de[3], 10);
  }
  if (jahr < 2000 || jahr > 2100 || monat < 1 || monat > 12 || tag < 1) return null;
  // Echtes Kalenderdatum? (Tage im Monat, inkl. Schaltjahr)
  const tageImMonat = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
  if (tag > tageImMonat) return null;
  return { jahr, monat, tag };
}

/** Meldung für Nutzer, wenn der Meldeschluss kein vollständiges Datum ist. */
export const MELDESCHLUSS_FEHLER = `Bitte den Meldeschluss als vollständiges Datum angeben, z. B. 25.12.${new Date().getFullYear()}`;

/** Ist der Meldeschluss ein vollständiges, echtes Datum ("TT.MM.JJJJ" oder "JJJJ-MM-TT")? */
export function meldeschlussIstVollstaendig(text?: string | null): boolean {
  return zerlegeMeldeschluss(text) !== null;
}

/**
 * Parst einen Meldeschluss-String in ein Date (Ende des Tags, 23:59:59.999 UTC, damit der
 * Kalendertag zeitzonenunabhängig stabil bleibt). Unterstützt "TT.MM.JJJJ" und "JJJJ-MM-TT".
 * Unvollständige oder ungültige Angaben (z. B. "15.12." oder "15.12.26") ergeben null.
 * Für Fristvergleiche NICHT dieses Date mit der Uhrzeit vergleichen, sondern
 * istMeldeschlussAbgelaufen bzw. meldeschlussKalendertag nutzen (Kalendertag Europe/Berlin).
 */
export function parseMeldeschluss(meldeschluss?: string | null): Date | null {
  const z = zerlegeMeldeschluss(meldeschluss);
  if (!z) return null;
  return new Date(Date.UTC(z.jahr, z.monat - 1, z.tag, 23, 59, 59, 999));
}

/**
 * Kalendertag (YYYY-MM-DD) in Deutschland (Europe/Berlin) für einen Zeitpunkt.
 * Unabhängig von der Zeitzone des Geräts bzw. Servers (Vercel läuft in UTC).
 */
export function kalendertagBerlin(jetzt: Date = new Date()): string {
  try {
    // 'en-CA' liefert das Format YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(jetzt);
  } catch {
    // Fallback (sehr alte Umgebungen ohne Zeitzonen-Unterstützung): lokales Datum
    const m = String(jetzt.getMonth() + 1).padStart(2, '0');
    const d = String(jetzt.getDate()).padStart(2, '0');
    return `${jetzt.getFullYear()}-${m}-${d}`;
  }
}

/**
 * Letzter Tag der Meldefrist als Kalendertag (YYYY-MM-DD), oder null.
 * Unterstützt "JJJJ-MM-TT" und "TT.MM.JJJJ". Unvollständige oder ungültige Werte ergeben null.
 */
export function meldeschlussKalendertag(meldeschluss?: string | null, _jetzt: Date = new Date()): string | null {
  const z = zerlegeMeldeschluss(meldeschluss);
  if (!z) return null;
  return `${String(z.jahr).padStart(4, '0')}-${String(z.monat).padStart(2, '0')}-${String(z.tag).padStart(2, '0')}`;
}

/**
 * Prüft, ob der Meldeschluss einer Saison abgelaufen ist.
 *
 * Die Frist gilt bis einschließlich 23:59 Uhr (deutsche Zeit) am letzten Tag.
 * Verglichen werden Kalendertage in Europe/Berlin, daher gilt dieselbe Antwort
 * im Browser (jede Zeitzone) und auf dem Server (UTC), auch bei Sommer-/Winterzeit.
 * Ohne (gültigen) Meldeschluss gilt: nicht abgelaufen.
 */
export function istMeldeschlussAbgelaufen(saison: SaisonLike | null | undefined, jetzt: Date = new Date()): boolean {
  const letzterTag = meldeschlussKalendertag(saison?.meldeschluss, jetzt);
  if (!letzterTag) return false;
  return kalendertagBerlin(jetzt) > letzterTag;
}

/**
 * Sortiert Saisons: aktive (Meldeschluss offen) zuerst, dann nach Jahr absteigend,
 * zuletzt alphabetisch nach Name. Verändert das übergebene Array nicht.
 */
export function sortiereSaisons<T extends SaisonLike>(saisons: T[], jetzt: Date = new Date()): T[] {
  return [...saisons].sort((a, b) => {
    const aAbgelaufen = istMeldeschlussAbgelaufen(a, jetzt);
    const bAbgelaufen = istMeldeschlussAbgelaufen(b, jetzt);
    if (aAbgelaufen !== bAbgelaufen) return aAbgelaufen ? 1 : -1; // aktive zuerst
    const jahrDiff = (b.jahr || 0) - (a.jahr || 0);
    if (jahrDiff !== 0) return jahrDiff;
    return (a.name || '').localeCompare(b.name || '');
  });
}

/**
 * Anzeigetext für eine Saison im Dropdown, inkl. Disziplin-Typ und
 * optionalem Hinweis, wenn der Meldeschluss vorbei ist.
 */
export function saisonAnzeigeText(saison: SaisonLike, jetzt: Date = new Date()): string {
  const basis = saison.disziplinTyp ? `${saison.name} (${saison.disziplinTyp})` : (saison.name || 'Saison');
  return istMeldeschlussAbgelaufen(saison, jetzt) ? `${basis} — Meldeschluss vorbei` : basis;
}
