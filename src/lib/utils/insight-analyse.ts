// src/lib/utils/insight-analyse.ts
// Reine Rechenlogik für Trends und Prognosen (ohne Firebase, testbar).
// Grundsatz: Ohne ausreichende Datenbasis wird keine Aussage getroffen.

/** Mindestanzahl Durchgänge für Trends und Ranglisten. */
export const MIN_DURCHGAENGE = 3;
/** Mindestanzahl Mannschaften einer Liga für Aufstiegs-/Abstiegsaussagen. */
export const MIN_TEAMS_PROGNOSE = 4;

export type TeamTrend = 'up' | 'down' | 'stable' | 'unknown';
export type SchuetzenTrend = 'rising' | 'stable' | 'falling';

const istZahl = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Trend einer Mannschaft aus ihren Durchgangssummen (in Durchgangs-Reihenfolge). Unter 3 Durchgängen: 'unknown'. */
export function teamTrend(durchgangsSummen: number[], schwelle = 20): TeamTrend {
  const werte = durchgangsSummen.filter(istZahl);
  if (werte.length < MIN_DURCHGAENGE) return 'unknown';
  const mittel = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const diff = mittel(werte.slice(-2)) - mittel(werte.slice(0, 2));
  if (diff > schwelle) return 'up';
  if (diff < -schwelle) return 'down';
  return 'stable';
}

/** Trend eines Schützen (erste gegen zweite Hälfte). Unter 3 Durchgängen: null ("zu wenig Daten"). */
export function schuetzenTrend(
  ergebnisse: number[],
  schwelle = 1.5
): { trend: SchuetzenTrend; wert: number } | null {
  const werte = ergebnisse.filter(istZahl);
  if (werte.length < MIN_DURCHGAENGE) return null;
  const mitte = Math.floor(werte.length / 2);
  const mittel = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const diff = mittel(werte.slice(mitte)) - mittel(werte.slice(0, mitte));
  const trend: SchuetzenTrend = diff > schwelle ? 'rising' : diff < -schwelle ? 'falling' : 'stable';
  return { trend, wert: diff };
}

/**
 * Ausgeglichenheit einer Liga (0 bis 1) aus den Punktzahlen der Teams.
 * null, wenn weniger als 2 Teams Punkte haben oder der Mittelwert nicht positiv ist.
 */
export function ausgeglichenheit(punkte: number[]): { mittelwert: number; wert: number } | null {
  const p = punkte.filter(x => istZahl(x) && x > 0);
  if (p.length < 2) return null;
  const mittelwert = p.reduce((s, v) => s + v, 0) / p.length;
  if (!(mittelwert > 0)) return null;
  const varianz = p.reduce((s, v) => s + (v - mittelwert) ** 2, 0) / p.length;
  const wert = Math.min(1, Math.max(0, 1 - Math.sqrt(varianz) / mittelwert));
  return { mittelwert, wert };
}

/** Ist die Datenlage für Aufstiegs-/Abstiegsaussagen belastbar? Genug Teams, und alle haben mindestens 3 Durchgänge. */
export function prognoseBelastbar(teams: Array<{ roundsPlayed: number }>): boolean {
  return teams.length >= MIN_TEAMS_PROGNOSE && teams.every(t => t.roundsPlayed >= MIN_DURCHGAENGE);
}
