/**
 * Helper functions for generating season-specific collection names
 */

import type { FirestoreLeagueSpecificDiscipline } from '@/types/rwk';

/**
 * Generates season-specific collection name based on year and discipline
 */
export function getSeasonSpecificScoresCollection(
  competitionYear: number,
  leagueType: FirestoreLeagueSpecificDiscipline
): string {
  // Normalisiere Disziplin-Namen
  let normalizedDiscipline = 'UNKNOWN';
  
  if (['KK', 'KKG'].includes(leagueType)) {
    normalizedDiscipline = 'KK';
  } else if (['LG', 'LGA', 'LGS', 'LP', 'LPA', 'LD'].includes(leagueType)) {
    // 'LD' (Saison-Typ Luftdruck, auch im Tabellen-Filter) gehört ebenfalls hierher. Bisher ergab
    // es rwk_scores_JAHR_UNKNOWN; diese Collection gibt es in der Datenbank nicht (geprüft 08.12.2026).
    // Gleiche Gruppierung wie getDisciplineCategory in types/rwk.ts.
    // LGS (Luftgewehr Freihand) gehört zur Luftdruck-Kategorie und MUSS hier
    // gelistet sein – sonst landet ein LGS-Ergebnis in rwk_scores_JAHR_UNKNOWN
    // statt _LD und wäre für Tabellen und Statistik unauffindbar.
    normalizedDiscipline = 'LD';
  } else if (leagueType === 'KKP') {
    normalizedDiscipline = 'KKP';
  }
  return `rwk_scores_${competitionYear}_${normalizedDiscipline}`;
}

/**
 * Tries to get season-specific collection, falls back to original
 */
export function getScoresCollectionName(
  competitionYear?: number,
  leagueType?: FirestoreLeagueSpecificDiscipline
): string {
  if (competitionYear && leagueType) {
    return getSeasonSpecificScoresCollection(competitionYear, leagueType);
  }
  
  return 'rwk_scores'; // Fallback to original collection
}