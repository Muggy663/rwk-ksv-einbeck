// src/lib/km/vm-ergebnis.ts
// Vereinsmeisterschafts-Ergebnis (VM) beim Melden: immer mit Zehnteln möglich, Komma oder Punkt,
// gespeichert wird eine Zahl mit höchstens einer Nachkommastelle.

/** "387,5" | "387.5" | " 387 " | 387.5 -> 387.5; ungültig, leer, negativ oder 0 -> null. */
export function parseRingen(eingabe: unknown): number | null {
  if (eingabe === null || eingabe === undefined) return null;
  if (typeof eingabe === 'number') {
    if (!Number.isFinite(eingabe) || eingabe <= 0) return null;
    const gerundet = Math.round(eingabe * 10) / 10;
    return Math.abs(gerundet - eingabe) < 1e-9 ? gerundet : null; // mehr als eine Nachkommastelle: ablehnen
  }
  const t = String(eingabe).trim().replace(/\s+/g, '').replace(',', '.');
  // höchstens eine Nachkommastelle: mehr würde stillschweigend gerundet
  if (!t || !/^\d{1,4}(\.\d?)?$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 10) / 10;
}

/** Deutsche Anzeige: 387 -> "387", 387.5 -> "387,5". */
export function formatRingen(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace('.', ',');
}

/**
 * Plausibilität: höchstens 10,9 Ringe je Schuss. Ist die Schusszahl unbekannt, gilt die Obergrenze
 * der größten üblichen Disziplin (60 Schuss). Gibt einen Fehlertext oder null zurück.
 */
export function pruefeVmRingen(ringe: number, schusszahl?: number | null): string | null {
  const schuesse = schusszahl && schusszahl > 0 ? schusszahl : 60;
  const max = Math.round(schuesse * 10.9 * 10) / 10;
  if (ringe > max) return `Mehr als ${formatRingen(max)} Ringe sind bei ${schuesse} Schuss nicht möglich.`;
  return null;
}
