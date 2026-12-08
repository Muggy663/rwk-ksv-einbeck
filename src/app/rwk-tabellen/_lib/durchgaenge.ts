import type { FirestoreLeagueSpecificDiscipline } from '@/types/rwk';
import { getDisciplineCategory } from '@/types/rwk';

/**
 * Anzahl der Durchgänge je Disziplin. Eine Quelle für die RWK-Tabellen.
 *
 * Gleiche Gruppierung wie league-shot-config.ts (getDisciplineCategory):
 * - Luftdruck (LG, LGA, LGS, LP, LPA, LD): 5 Durchgänge
 * - Kleinkaliber (KK, KKG, KKP): 5 Durchgänge
 * Geprüft an den Daten (08.12.2026): Luftdruck 2026 hat 95 Ergebnisse im 5. Durchgang,
 * Termine "5. Durchgang KOL LGA". Die frühere Annahme "Luftdruck 4" (alter FAQ-Text) war falsch.
 *
 * Für unbekannte Disziplinen gibt es bewusst keinen Ersatzwert: Eine geratene Zahl würde die
 * Tabelle verfälschen. Stattdessen wird ein Fehler geworfen (code 'not-found', daher ohne Wiederholung).
 */
export function bestimmeDurchgangszahl(leagueType: FirestoreLeagueSpecificDiscipline | string | undefined | null): number {
  const kategorie = getDisciplineCategory((leagueType ?? undefined) as FirestoreLeagueSpecificDiscipline | undefined);
  if (kategorie === 'LG' || kategorie === 'KK') return 5;
  const fehler = new Error(`Die Durchgangszahl für die Disziplin "${leagueType ?? 'unbekannt'}" ist nicht bekannt.`);
  (fehler as Error & { code?: string }).code = 'not-found';
  throw fehler;
}
