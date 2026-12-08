// Reine Logik der Team-Bereinigung: ungültige Schützen-IDs in Mannschaften finden.
// Wichtig: Die Eingaben müssen vom SERVER stammen (getDocsRobust), sonst gelten Schützen fälschlich als "nicht vorhanden".

export interface CleanupTeam {
  id: string;
  name?: string;
  leagueId?: string;
  shooterIds?: string[];
}

export interface CleanupShooterRef {
  id: string;
  name?: string;
}

export interface TeamCleanupAnalysis<T extends CleanupTeam = CleanupTeam> {
  team: T;
  totalShooters: number;
  validShooters: number;
  invalidShooterIds: string[];
  validShooterNames: string[];
}

/** Unterhalb dieser Zahl geladener Schützen wird nicht bereinigt (Verdacht auf unvollständige Daten). */
export const MIN_SCHUETZEN_FUER_BEREINIGUNG = 20;

/**
 * Prüft, ob die geladene Schützenzahl plausibel ist. Liefert eine Fehlermeldung oder null.
 * Unplausibel: zu wenige Schützen insgesamt oder mehr als die Hälfte der (mindestens 10) referenzierten IDs fehlt.
 */
export function pruefeSchuetzenPlausibilitaet(
  teams: CleanupTeam[],
  schuetzen: CleanupShooterRef[]
): string | null {
  if (schuetzen.length < MIN_SCHUETZEN_FUER_BEREINIGUNG) {
    return `Es wurden nur ${schuetzen.length} Schützen geladen (mindestens ${MIN_SCHUETZEN_FUER_BEREINIGUNG} erwartet). Die Daten sind vermutlich unvollständig. Es wird nichts bereinigt.`;
  }
  const vorhanden = new Set(schuetzen.map(s => s.id));
  const referenziert = new Set<string>();
  teams.forEach(t => (t.shooterIds || []).forEach(id => referenziert.add(id)));
  if (referenziert.size >= 10) {
    let fehlend = 0;
    referenziert.forEach(id => { if (!vorhanden.has(id)) fehlend++; });
    if (fehlend / referenziert.size > 0.5) {
      return `${fehlend} von ${referenziert.size} in Mannschaften verwendeten Schützen-IDs wurden nicht gefunden (mehr als die Hälfte). Das ist unplausibel, vermutlich sind die Schützendaten unvollständig geladen. Es wird nichts bereinigt.`;
    }
  }
  return null;
}

export function analysiereTeams<T extends CleanupTeam>(
  teams: T[],
  schuetzen: CleanupShooterRef[]
): TeamCleanupAnalysis<T>[] {
  const byId = new Map(schuetzen.map(s => [s.id, s]));
  const ergebnis: TeamCleanupAnalysis<T>[] = [];
  for (const team of teams) {
    const ids = team.shooterIds || [];
    const gueltig: string[] = [];
    const ungueltig: string[] = [];
    const namen: string[] = [];
    for (const id of ids) {
      const s = byId.get(id);
      if (s) {
        gueltig.push(id);
        if (s.name) namen.push(s.name);
      } else {
        ungueltig.push(id);
      }
    }
    if (ungueltig.length > 0) {
      ergebnis.push({
        team,
        totalShooters: ids.length,
        validShooters: gueltig.length,
        invalidShooterIds: ungueltig,
        validShooterNames: namen,
      });
    }
  }
  return ergebnis;
}
