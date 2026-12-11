// EINE Regel für das Ergebnis eines Schießnachweis-Eintrags.
//
// In der Datenbank liegen (Stand 12/2026, 122 Einträge) mehrere Varianten nebeneinander:
//   - Wizard bis 3.4.3: ergebnis = ganze Ringe, ergebnisZehntel = Zehntel-Summe
//   - Bearbeiten-Seite: ergebnis = Zehntel-Summe, ergebnisGanzeRinge = ganze Ringe
//   - Alt/Import:       nur ergebnis (ganz oder Zehntel)
// Gelesen wird ab jetzt nur noch über leseErgebnis(); geschrieben wird über schreibeErgebnis():
//   ergebnis = ganze Ringe, ergebnisGanzeRinge = ganze Ringe, ergebnisZehntel = Zehntel (falls vorhanden).
// Vorhandene Daten werden NICHT umgeschrieben; sie werden beim Lesen richtig gedeutet und beim
// nächsten Speichern des Eintrags einheitlich abgelegt.

export interface ErgebnisWerte {
  /**
   * Ganze Ringe: Summe der ganzen Ringe JE SCHUSS (10,5 zählt 10) bzw. die eingegebene ganze Zahl.
   * Aus einer Zehntel-Summe lässt sie sich nicht berechnen (312,4 bei 30 Schuss kann 300 bis 312 sein);
   * ist sie unbekannt, steht hier 0.
   */
  ganz: number;
  /** Zehntel-Ergebnis, falls bekannt (sonst null) */
  zehntel: number | null;
}

interface ErgebnisQuelle {
  ergebnis?: unknown;
  ergebnisGanzeRinge?: unknown;
  ergebnisZehntel?: unknown;
  serien?: unknown;
}

const zahl = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const runde1 = (v: number): number => Math.round(v * 10) / 10;

/**
 * Ganze und Zehntel-Summe aus Serien. Ganze Ringe werden je Schuss abgeschnitten und addiert.
 * Eine Serie, für die nur eine Zehntel-Summe erfasst ist, liefert keine ganzen Ringe: dann ist ganz = 0 (unbekannt).
 */
export function ausSerien(serien: unknown): ErgebnisWerte | null {
  if (!Array.isArray(serien) || serien.length === 0) return null;
  let ganz = 0;
  let zehntel = 0;
  let irgendwas = false;
  let mitZehntel = false;
  let ganzUnbekannt = false;
  for (const s of serien as Array<{ schuesse?: Array<number | { wert?: number }>; summe?: number }>) {
    const schuesse = Array.isArray(s?.schuesse) ? s.schuesse : [];
    const werte = schuesse
      .map(x => (typeof x === 'number' ? x : zahl(x?.wert)))
      .filter((w): w is number => w !== null && w > 0);
    if (werte.length > 0) {
      irgendwas = true;
      for (const w of werte) {
        ganz += Math.floor(w);
        zehntel += w;
        if (!Number.isInteger(w)) mitZehntel = true;
      }
    } else if (zahl(s?.summe) && (s.summe as number) > 0) {
      // Serie nur als Summe erfasst: ganze Summe zählt als ganze Ringe; eine Zehntel-Summe nicht
      irgendwas = true;
      const summe = s.summe as number;
      if (Number.isInteger(summe)) ganz += summe;
      else { ganzUnbekannt = true; mitZehntel = true; }
      zehntel += summe;
    }
  }
  if (!irgendwas) return null;
  return { ganz: ganzUnbekannt ? 0 : ganz, zehntel: mitZehntel ? runde1(zehntel) : null };
}

/** Liest das Ergebnis eines Eintrags, egal in welcher Variante es gespeichert wurde. */
export function leseErgebnis(e: ErgebnisQuelle): ErgebnisWerte {
  const erg = zahl(e.ergebnis);
  const ganzFeld = zahl(e.ergebnisGanzeRinge);
  const zehntelFeld = zahl(e.ergebnisZehntel);

  let ganz: number | null = ganzFeld && ganzFeld > 0 ? ganzFeld : null;
  if (ganz === null && erg !== null && erg > 0) {
    // Nur Zehntel bekannt: ganze Ringe nur aus Einzelschüssen, niemals durch Abrunden der Summe
    ganz = Number.isInteger(erg) ? erg : (ausSerien(e.serien)?.ganz ?? 0);
  }
  if (ganz === null) ganz = ausSerien(e.serien)?.ganz ?? 0;

  let zehntel: number | null = zehntelFeld && zehntelFeld > 0 ? zehntelFeld : null;
  // Bearbeiten-Seite: Zehntel steht in "ergebnis", ganze Ringe extra
  if (zehntel === null && erg !== null && erg > 0 && (!Number.isInteger(erg) || (ganzFeld !== null && erg !== ganzFeld))) zehntel = erg;
  if (zehntel === null) zehntel = ausSerien(e.serien)?.zehntel ?? null;
  // Plausibel: Zehntel ist nie kleiner als die ganzen Ringe
  if (zehntel !== null && ganz > 0 && zehntel < ganz) zehntel = null;

  return { ganz, zehntel: zehntel === null ? null : runde1(zehntel) };
}

/** Felder zum Speichern (immer alle drei, einheitlich). */
export function schreibeErgebnis(w: ErgebnisWerte): { ergebnis: number; ergebnisGanzeRinge: number; ergebnisZehntel: number | null } {
  return {
    ergebnis: w.ganz,
    ergebnisGanzeRinge: w.ganz,
    ergebnisZehntel: w.zehntel !== null && w.zehntel > 0 ? runde1(w.zehntel) : null,
  };
}

/** Bester verfügbarer Wert für Vergleiche (Zehntel, wenn vorhanden, sonst ganz). */
export function vergleichswert(w: ErgebnisWerte): number {
  return w.zehntel ?? w.ganz;
}

/** Ringe pro Schuss; null bei fehlender/ungültiger Schusszahl. */
export function proSchuss(wert: number, schussAnzahl: unknown): number | null {
  const n = zahl(schussAnzahl);
  if (!n || n <= 0) return null;
  return wert / n;
}

/** Deutsche Zahl: 337 / 337,5 (ohne Fließkomma-Rauschen). */
export function zahlDe(v: number | null | undefined, stellen?: number): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  const s = stellen ?? (Number.isInteger(runde1(v)) ? 0 : 1);
  return v.toLocaleString('de-DE', { minimumFractionDigits: s, maximumFractionDigits: s });
}

/** Text wie im Schützenalltag: "337 Ringe (337,5)" bzw. "337 Ringe". */
export function ergebnisText(w: ErgebnisWerte): string {
  if (w.ganz <= 0 && w.zehntel !== null) return `${zahlDe(w.zehntel, 1)} (ganze Ringe fehlen)`;
  return w.zehntel !== null ? `${zahlDe(w.ganz, 0)} Ringe (${zahlDe(w.zehntel, 1)})` : `${zahlDe(w.ganz, 0)} Ringe`;
}

/**
 * Prüft ein eingegebenes Ergebnis gegen die Schusszahl. null = in Ordnung, sonst Fehlertext.
 * Ganze Ringe: höchstens 10 je Schuss. Zehntel: höchstens maxZehntelProSchuss (10,9) je Schuss.
 */
export function pruefeErgebnis(w: ErgebnisWerte, schussAnzahl: number, maxZehntelProSchuss = 10.9): string | null {
  if (!Number.isFinite(schussAnzahl) || schussAnzahl <= 0) return 'Bitte eine gültige Schusszahl angeben.';
  if ((!Number.isFinite(w.ganz) || w.ganz <= 0) && w.zehntel !== null && w.zehntel > 0) {
    return 'Die ganzen Ringe fehlen. Aus der Zehntel-Summe lassen sie sich nicht berechnen (jeder Schuss zählt nur seinen ganzen Ring). Bitte trag die Einzelschüsse oder die ganzen Ringe ein.';
  }
  if (!Number.isFinite(w.ganz) || w.ganz <= 0) return 'Bitte ein Ergebnis größer als 0 eingeben.';
  if (!Number.isInteger(w.ganz)) return 'Die ganzen Ringe bitte ohne Komma eingeben (Zehntel ins Zehntel-Feld).';
  if (w.ganz > schussAnzahl * 10) return `Mehr als ${schussAnzahl * 10} ganze Ringe sind bei ${schussAnzahl} Schuss nicht möglich.`;
  if (w.zehntel !== null) {
    if (w.zehntel < w.ganz) return 'Das Zehntel-Ergebnis kann nicht kleiner als die ganzen Ringe sein.';
    if (w.zehntel > schussAnzahl * Math.max(10, maxZehntelProSchuss) + 0.001) return `Mehr als ${zahlDe(schussAnzahl * maxZehntelProSchuss, 1)} sind bei ${schussAnzahl} Schuss nicht möglich.`;
    if (w.zehntel > w.ganz + schussAnzahl * 0.9 + 0.001) return 'Das Zehntel-Ergebnis passt nicht zu den ganzen Ringen.';
  }
  return null;
}

/**
 * Serien vor dem Speichern aufräumen: leere Schussfelder (0) entfernen, Serien ganz ohne Werte weglassen.
 * Sonst erscheinen Platzhalter als "schlechtester Schuss 0" und leere Serien in der Anzahl.
 */
export function bereinigeSerien<T extends { schuesse?: Array<{ wert?: number } | number>; summe?: number }>(serien: T[] | undefined | null): T[] | undefined {
  if (!Array.isArray(serien)) return undefined;
  const sauber = serien
    .map(s => ({ ...s, schuesse: (Array.isArray(s.schuesse) ? s.schuesse : []).filter(x => (typeof x === 'number' ? x : x?.wert ?? 0) > 0) }))
    .filter(s => s.schuesse.length > 0 || (typeof s.summe === 'number' && s.summe > 0));
  return sauber.length > 0 ? (sauber as T[]) : undefined;
}

/** Zahl aus Eingabe (Komma oder Punkt). Leer/ungültig -> null. */
export function leseEingabe(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  const t = String(text).trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
