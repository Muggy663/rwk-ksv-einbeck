import type { FirestoreLeagueSpecificDiscipline } from '@/types/rwk';
import { getDisciplineCategory } from '@/types/rwk';

/**
 * Anzahl der Durchgänge je Disziplin. Eine Quelle für die RWK-Tabellen.
 *
 * Gleiche Gruppierung wie league-shot-config.ts (getDisciplineCategory):
 * - LG-Gruppe (LG, LGA, LGS, LP, LPA, LD): 400 Ringe, 4 Durchgänge
 * - KK-Gruppe (KK, KKG, KKP): 300 Ringe, 5 Durchgänge
 *
 * Für unbekannte Disziplinen gibt es bewusst keinen Ersatzwert: Eine geratene Zahl würde die
 * Tabelle verfälschen. Stattdessen wird ein Fehler geworfen (code 'not-found', daher ohne Wiederholung).
 */
export function bestimmeDurchgangszahl(leagueType: FirestoreLeagueSpecificDiscipline | string | undefined | null): number {
  const kategorie = getDisciplineCategory((leagueType ?? undefined) as FirestoreLeagueSpecificDiscipline | undefined);
  if (kategorie === 'LG') return 4;
  if (kategorie === 'KK') return 5;
  const fehler = new Error(`Die Durchgangszahl für die Disziplin "${leagueType ?? 'unbekannt'}" ist nicht bekannt.`);
  (fehler as Error & { code?: string }).code = 'not-found';
  throw fehler;
}
