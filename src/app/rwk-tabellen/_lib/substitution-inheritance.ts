import type { IndividualShooterDisplayData } from '@/types/rwk';

/** Minimale Sicht auf eine Ersetzung (aus team_substitutions). */
export interface InheritanceSubstitution {
  teamId: string;
  originalShooterId: string;
  replacementShooterId: string;
  originalShooterName?: string;
  /** Der Ersatzschütze schießt ab diesem Durchgang. */
  fromRound: number;
}

/** Minimale Sicht auf ein Ergebnis. */
export interface InheritanceScore {
  shooterId: string;
  teamId: string;
  durchgang: number;
  totalRinge: number;
  isSubstitutionCopy?: boolean;
}

/**
 * Ersatzschütze übernimmt die bisherigen Ergebnisse des ersetzten Schützen
 * (RWK-Ordnung §12): Durchgänge VOR dem Wechsel, aus den Ergebnissen des
 * ersetzten Schützen in derselben Mannschaft.
 *
 * Die übernommenen Ergebnisse zählen in Gesamt/Schnitt des Ersatzschützen
 * (sonst läge er in der Einzelrangliste nur wegen des späteren Einstiegs hinten).
 * Eigene Ergebnisse des Ersatzschützen haben Vorrang und werden nie überschrieben.
 *
 * Mutiert die Einträge in `shootersById` (results, individualResults,
 * inheritedRounds, inheritedFromName) und ändert sonst nichts.
 * Reine Funktion ohne Datenbankzugriff, daher testbar.
 */
export function applySubstitutionInheritance(
  shootersById: Map<string, IndividualShooterDisplayData>,
  substitutions: Iterable<InheritanceSubstitution>,
  scores: InheritanceScore[],
  numRounds: number
): void {
  for (const sub of substitutions) {
    if (!sub.replacementShooterId || !sub.originalShooterId || typeof sub.fromRound !== 'number') continue;
    const replacement = shootersById.get(sub.replacementShooterId);
    if (!replacement) continue;

    const inherited: number[] = [];
    for (const score of scores) {
      if (
        score.shooterId !== sub.originalShooterId ||
        score.teamId !== sub.teamId ||
        score.isSubstitutionCopy === true ||
        typeof score.totalRinge !== 'number' ||
        score.durchgang < 1 ||
        score.durchgang >= sub.fromRound ||
        score.durchgang > numRounds
      ) continue;

      const key = `dg${score.durchgang}`;
      // Zählt dieser Durchgang für den Ersatzschützen bereits (eigenes Ergebnis)?
      const alreadyCounted = replacement.individualResults
        ? (replacement.individualResults[key] ?? null) !== null
        : (replacement.results[key] ?? null) !== null;
      if (alreadyCounted) continue;

      if (!replacement.individualResults) {
        replacement.individualResults = { ...replacement.results };
      }
      replacement.results[key] = score.totalRinge;
      replacement.individualResults[key] = score.totalRinge;
      inherited.push(score.durchgang);
    }

    if (inherited.length > 0) {
      replacement.inheritedRounds = [...(replacement.inheritedRounds || []), ...inherited].sort((a, b) => a - b);
      replacement.inheritedFromName = sub.originalShooterName || replacement.inheritedFromName;
    }
  }
}
