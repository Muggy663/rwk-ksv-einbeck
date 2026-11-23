// src/lib/utils/km-meldeschluss.ts
// Zentrale Logik rund um den KM-Meldeschluss.
// Ersetzt die zuvor mehrfach duplizierte Parsing-/Ablauf-/Sortier-Logik,
// damit alle KM-Seiten den Meldeschluss identisch behandeln.

export interface SaisonLike {
  id?: string;
  name?: string;
  jahr?: number;
  meldeschluss?: string; // "01.11.2025" (vollständig) oder "15.12." (Tag.Monat.)
  disziplinTyp?: string;
  [key: string]: any;
}

/**
 * Parst einen Meldeschluss-String in ein Date.
 * Unterstützt "DD.MM.YYYY" und "DD.MM." (dann aktuelles Jahr).
 * Gibt null zurück, wenn kein/kein gültiger Meldeschluss vorliegt.
 */
export function parseMeldeschluss(meldeschluss?: string | null): Date | null {
  if (!meldeschluss || typeof meldeschluss !== 'string') return null;

  // ISO-Format "YYYY-MM-DD" (z. B. RWK-Meldeschluss aus der Saisonverwaltung)
  const iso = meldeschluss.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const [, jahrStr, monatStr, tagStr] = iso;
    // Ende des Meldeschluss-Tags in UTC (23:59:59), damit der Kalendertag
    // zeitzonenunabhängig stabil bleibt (Server läuft in UTC, Anzeige/Format
    // muss ebenfalls UTC verwenden).
    return new Date(Date.UTC(parseInt(jahrStr, 10), parseInt(monatStr, 10) - 1, parseInt(tagStr, 10), 23, 59, 59, 999));
  }

  const teile = meldeschluss.split('.').map((t) => t.trim()).filter((t) => t !== '');
  if (teile.length < 2) return null;

  const tag = parseInt(teile[0], 10);
  const monat = parseInt(teile[1], 10);
  if (isNaN(tag) || isNaN(monat)) return null;

  const jahr = teile.length >= 3 && teile[2] ? parseInt(teile[2], 10) : new Date().getFullYear();
  if (isNaN(jahr)) return null;

  // Ende des Meldeschluss-Tags (23:59:59) in UTC — Kalendertag bleibt stabil.
  return new Date(Date.UTC(jahr, monat - 1, tag, 23, 59, 59, 999));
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
 * Unterstützt "YYYY-MM-DD", "DD.MM.YYYY" und "DD.MM." (dann Jahr von `jetzt`).
 * Ungültige Werte (Monat/Tag außerhalb des Bereichs, unplausibles Jahr) ergeben null.
 */
export function meldeschlussKalendertag(meldeschluss?: string | null, jetzt: Date = new Date()): string | null {
  if (!meldeschluss || typeof meldeschluss !== 'string') return null;

  let jahr: number;
  let monat: number;
  let tag: number;

  const iso = meldeschluss.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    jahr = parseInt(iso[1], 10);
    monat = parseInt(iso[2], 10);
    tag = parseInt(iso[3], 10);
  } else {
    const teile = meldeschluss.split('.').map((t) => t.trim()).filter((t) => t !== '');
    if (teile.length < 2) return null;
    tag = parseInt(teile[0], 10);
    monat = parseInt(teile[1], 10);
    jahr = teile.length >= 3 && teile[2] ? parseInt(teile[2], 10) : parseInt(kalendertagBerlin(jetzt).slice(0, 4), 10);
  }

  if (isNaN(tag) || isNaN(monat) || isNaN(jahr)) return null;
  if (monat < 1 || monat > 12 || tag < 1 || tag > 31) return null;
  if (jahr < 2000 || jahr > 2100) return null;

  return `${String(jahr).padStart(4, '0')}-${String(monat).padStart(2, '0')}-${String(tag).padStart(2, '0')}`;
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
