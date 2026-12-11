// Kalendertage für den Schießnachweis. Ein Eintrag hat einen TAG, keine Uhrzeit.
// Gespeichert wird 12:00 Uhr Ortszeit: so bleibt der Tag in jeder Zeitzone gleich
// (bisher: UTC-Mitternacht aus dem Formular und Ortszeit-Mitternacht aus dem Import,
// dadurch erkannte der Import doppelte Einträge nicht).

/** "JJJJ-MM-TT" (Datumsfeld) -> Date (12:00 Ortszeit). Ungültig -> null. */
export function datumAusEingabe(wert: string | null | undefined): Date | null {
  const m = String(wert ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  return isNaN(d.getTime()) || d.getDate() !== Number(m[3]) ? null : d;
}

/** Date -> "JJJJ-MM-TT" in Ortszeit (für Datumsfelder und Vergleiche). */
export function tagSchluessel(d: Date | null | undefined): string {
  if (!d || isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Heute als "JJJJ-MM-TT" in Ortszeit. */
export function heuteSchluessel(): string {
  return tagSchluessel(new Date());
}

/** Deutsches Datum "TT.MM.JJJJ" (auch zweistellige Jahre) -> Date 12:00. Ungültig -> null. */
export function datumAusDeutsch(wert: string): Date | null {
  const m = String(wert ?? '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (m) {
    const jahr = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(jahr, Number(m[2]) - 1, Number(m[1]), 12, 0, 0);
    return isNaN(d.getTime()) || d.getDate() !== Number(m[1]) ? null : d;
  }
  // ISO (z. B. aus eigener JSON-Sicherung); sonst nichts raten ("5" ist kein Datum)
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(wert ?? '').trim())) return null;
  const iso = new Date(wert);
  if (isNaN(iso.getTime())) return null;
  return new Date(iso.getFullYear(), iso.getMonth(), iso.getDate(), 12, 0, 0);
}

/** Anzahl verschiedener Schießtage (für Nachweise gegenüber Behörden zählt der Tag). */
export function anzahlSchiesstage(daten: Array<Date | null | undefined>): number {
  return new Set(daten.map(tagSchluessel).filter(Boolean)).size;
}
