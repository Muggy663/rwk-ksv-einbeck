// src/lib/utils/statistik-aufbereitung.ts
// Reine Hilfsfunktionen für die Statistik-Seiten (ohne Firebase, testbar).

/** Alle vorkommenden Durchgangsnummern aus Schlüsseln wie "dg1", "dg12", aufsteigend und ohne Doppelte. */
export function durchgangsNummern(ergebnisse: Array<{ results: Record<string, unknown> }>): number[] {
  const menge = new Set<number>();
  for (const e of ergebnisse) {
    for (const key of Object.keys(e.results ?? {})) {
      const m = /^dg(\d+)$/.exec(key);
      if (m) menge.add(Number(m[1]));
    }
  }
  return Array.from(menge).sort((a, b) => a - b);
}

export interface TeamKennzahlen {
  /** Teams mit mindestens einem Ergebnis */
  anzahlGewertet: number;
  /** Mittel der Team-Durchschnitte; null, wenn kein Team gewertet wurde */
  durchschnitt: number | null;
  besteMannschaft: string | null;
}

/** Kennzahlen aus der VOLLSTÄNDIGEN Teamliste (nicht aus der für das Diagramm gekürzten). */
export function teamKennzahlen(
  teams: Array<{ teamName: string; averageScore: number; roundsShot: number; anzahlSchuetzen?: number; ausserKonkurrenz?: boolean }>
): TeamKennzahlen {
  // Einzelwertungen (unter 3 Schützen) und Mannschaften außer Konkurrenz zählen nicht mit
  const gewertet = teams.filter(t =>
    t.roundsShot > 0 && Number.isFinite(t.averageScore) &&
    !t.ausserKonkurrenz && !(typeof t.anzahlSchuetzen === 'number' && t.anzahlSchuetzen < 3)
  );
  if (gewertet.length === 0) return { anzahlGewertet: 0, durchschnitt: null, besteMannschaft: null };
  const summe = gewertet.reduce((s, t) => s + t.averageScore, 0);
  const beste = gewertet.reduce((b, t) => (t.averageScore > b.averageScore ? t : b));
  return {
    anzahlGewertet: gewertet.length,
    durchschnitt: summe / gewertet.length,
    besteMannschaft: beste.teamName,
  };
}

/**
 * Datenpunkte fürs Liniendiagramm: je Durchgang ein Punkt, je Schütze eine Reihe s0, s1 ...
 * Fehlende Durchgänge bleiben null (0 Ringe bleibt 0).
 */
export function liniendiagrammDaten(
  schuetzen: Array<{ shooterName: string; results: Record<string, number | null> }>,
  durchgaenge: number[]
): { punkte: Array<Record<string, number | string | null>>; reihen: Array<{ key: string; name: string }> } {
  const reihen = schuetzen.map((s, i) => ({ key: `s${i}`, name: s.shooterName }));
  const punkte = durchgaenge.map(dg => {
    const punkt: Record<string, number | string | null> = { name: `DG ${dg}` };
    schuetzen.forEach((s, i) => {
      const wert = s.results[`dg${dg}`];
      punkt[`s${i}`] = typeof wert === 'number' ? wert : null;
    });
    return punkt;
  });
  return { punkte, reihen };
}

/** Wie viele Vergleichs-Ergebnisse sind vorhanden? Hilfe für Leer-Zustände. */
export function summe(werte: number[]): number {
  return werte.reduce((a, b) => a + b, 0);
}

/**
 * Mannschaftsergebnis eines Durchgangs: Summe der besten 3 Einzelergebnisse (wie in der RWK-Tabelle).
 * Bei weniger als 3 Ergebnissen (Einzelwertung) zählen die vorhandenen.
 */
export function mannschaftsergebnisDurchgang(einzelergebnisse: number[]): number {
  return [...einzelergebnisse].sort((a, b) => b - a).slice(0, 3).reduce((s, w) => s + w, 0);
}
