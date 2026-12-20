// src/lib/km/vm-normalisieren.ts
// Serverseitige Prüfung des VM-Ergebnisses aus dem Request (Komma oder Punkt, Zehntel).
import { parseRingen, pruefeVmRingen } from './vm-ergebnis';

const MAX_TEXT = 500;

/** Größte Schusszahl einer Disziplin (aus schusszahlen[].schusszahl) oder null. */
export function groessteSchusszahl(disziplin: { schusszahlen?: Array<{ schusszahl?: unknown }> } | null | undefined): number | null {
  const liste = Array.isArray(disziplin?.schusszahlen) ? disziplin!.schusszahlen! : [];
  const zahlen = liste.map(s => Number(s?.schusszahl)).filter(n => Number.isFinite(n) && n > 0);
  return zahlen.length ? Math.max(...zahlen) : null;
}

/** Erzwingt Text, schneidet Leerraum ab und kürzt auf 500 Zeichen. */
export function alsText(wert: unknown): string {
  return (typeof wert === 'string' ? wert : '').trim().slice(0, MAX_TEXT);
}

export type VmPruefung = { ok: true; wert: { ringe: number; datum?: string; bemerkung: string } | null } | { ok: false; error: string };

/**
 * Normalisiert das VM-Ergebnis aus dem Request. Erlaubt: Zahl, Text ("387,5") oder
 * { ringe, datum, bemerkung }. Leer -> kein VM-Ergebnis. Gespeichert wird immer eine Zahl.
 */
export function normalisiereVmErgebnis(eingabe: unknown, schusszahl: number | null): VmPruefung {
  if (eingabe === null || eingabe === undefined || eingabe === '' || eingabe === false) return { ok: true, wert: null };
  let roh: unknown = eingabe;
  let datum: unknown;
  let bemerkung: unknown;
  if (typeof eingabe === 'object' && !Array.isArray(eingabe)) {
    const o = eingabe as { ringe?: unknown; datum?: unknown; bemerkung?: unknown };
    roh = o.ringe;
    datum = o.datum;
    bemerkung = o.bemerkung;
    if (roh === null || roh === undefined || (typeof roh === 'string' && roh.trim() === '')) return { ok: true, wert: null };
  } else if (typeof eingabe !== 'string' && typeof eingabe !== 'number') {
    return { ok: false, error: 'Das VM-Ergebnis ist keine gültige Zahl.' };
  }
  const ringe = parseRingen(roh);
  if (ringe === null) return { ok: false, error: 'Das VM-Ergebnis ist keine gültige Zahl.' };
  const grenze = pruefeVmRingen(ringe, schusszahl);
  if (grenze) return { ok: false, error: grenze };
  const wert: { ringe: number; datum?: string; bemerkung: string } = { ringe, bemerkung: alsText(bemerkung) };
  if (typeof datum === 'string' && datum.trim()) wert.datum = datum.trim().slice(0, 40);
  return { ok: true, wert };
}
