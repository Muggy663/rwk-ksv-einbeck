import { db } from '@/lib/firebase/config';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { getSeasonSpecificScoresCollection } from '@/lib/utils/collection-names';
import { TeamCalculationService } from '@/lib/services/team-calculation-service';
import { SubstitutionService, type SubstitutionInfo } from '@/lib/services/substitution-service';
import { bestimmeDurchgangszahl } from '@/app/rwk-tabellen/_lib/durchgaenge';
import type { ScoreEntry } from '@/types/rwk';
import { mitWiederholung } from '@/lib/utils/retry';

function wertungsSchuetzenFuer(shooterIds: unknown): number {
  const anzahl = Array.isArray(shooterIds) ? shooterIds.length : 0;
  return anzahl > 0 && anzahl < 3 ? anzahl : 3;
}

export interface ShooterPerformanceData {
  shooterId: string;
  shooterName: string;
  teamName: string;
  gender: 'male' | 'female' | 'unbekannt';
  results: { [key: string]: number | null };
  totalScore: number;
  roundsShot: number;
  averageScore: number;
}

export interface TeamComparisonData {
  teamId: string;
  teamName: string;
  leagueName: string;
  totalScore: number;
  roundsShot: number;
  averageScore: number;
  /** Anzahl gemeldeter Schützen (unter 3 = Einzelwertung, außer Wertung) */
  anzahlSchuetzen?: number;
  ausserKonkurrenz?: boolean;
}

export interface GenderDistributionData {
  male: number;
  female: number;
  /** Schützen ohne Geschlechtsangabe im Datensatz */
  unbekannt: number;
}

// Disziplin-Collections einer Saison (siehe getSeasonSpecificScoresCollection)
const DISZIPLIN_TYPEN = ['KK', 'LG', 'KKP'] as const;

type LigaTyp = string;

/** Fehler, wenn ein angefragtes Dokument (Saison, Liga) nicht existiert. Verhält sich wie Firestore 'not-found'. */
function nichtGefunden(was: string): Error & { code: string } {
  return Object.assign(new Error(`${was} nicht gefunden`), { code: 'not-found' });
}

/** Collection-Name für eine Saison und einen Liga-Typ. Der Name ist eindeutig bestimmt, keine Abfrage nötig. */
export function scoresCollectionFuer(competitionYear: number, leagueType: LigaTyp): string {
  return getSeasonSpecificScoresCollection(competitionYear, leagueType as any);
}

/** Alle Disziplin-Collections einer Saison (KK, LD, KKP) ohne Doppelte. */
export function alleScoresCollections(competitionYear: number): string[] {
  return Array.from(new Set(DISZIPLIN_TYPEN.map(t => scoresCollectionFuer(competitionYear, t))));
}

export async function ladeSaisonJahr(seasonId: string): Promise<number> {
  const seasonSnapshot = await getDocsRobust(
    query(collection(db, 'seasons'), where('__name__', '==', seasonId))
  );
  if (seasonSnapshot.empty) throw nichtGefunden('Saison');
  const jahr = Number(seasonSnapshot.docs[0].data().competitionYear);
  if (!Number.isFinite(jahr)) throw new Error('Saison hat kein gültiges Wettkampfjahr');
  return jahr;
}

/** Collections für die Auswahl: eine Liga -> deren Disziplin, "Alle" -> alle Disziplinen der Saison. */
export async function ermittleCollections(competitionYear: number, leagueId?: string): Promise<string[]> {
  if (leagueId && leagueId !== 'all') {
    const leagueSnapshot = await getDocsRobust(
      query(collection(db, 'rwk_leagues'), where('__name__', '==', leagueId))
    );
    if (leagueSnapshot.empty) throw nichtGefunden('Liga');
    const typ = leagueSnapshot.docs[0].data().type;
    if (!typ) throw new Error('Die Liga hat keinen Disziplin-Typ');
    return [scoresCollectionFuer(competitionYear, typ)];
  }
  return alleScoresCollections(competitionYear);
}

export function istRinge(wert: unknown): wert is number {
  return typeof wert === 'number' && Number.isFinite(wert);
}

export async function fetchShooterPerformanceData(
  seasonId: string,
  leagueId?: string,
  clubId?: string
): Promise<ShooterPerformanceData[]> {
  const competitionYear = await ladeSaisonJahr(seasonId);
  const collections = await ermittleCollections(competitionYear, leagueId);
  const nurLiga = !!leagueId && leagueId !== 'all';

  const snapshots = await Promise.all(collections.map(async name => {
    const constraints = [where('competitionYear', '==', competitionYear)];
    if (nurLiga) constraints.push(where('leagueId', '==', leagueId));
    const snap = await getDocsRobust(query(collection(db, name), ...constraints));
    return { name, snap };
  }));

  // Je Schütze und Disziplin ein Eintrag; Summen werden aus den Durchgängen berechnet (keine Doppelzählung).
  const shootersMap = new Map<string, ShooterPerformanceData>();
  for (const { name, snap } of snapshots) {
    snap.forEach(scoreDoc => {
      const scoreData = scoreDoc.data();
      const shooterId = scoreData.shooterId;
      if (!shooterId) return;
      if (clubId && clubId !== 'all' && clubId !== scoreData.clubId) return;

      const schluessel = `${name}|${shooterId}`;
      if (!shootersMap.has(schluessel)) {
        shootersMap.set(schluessel, {
          shooterId,
          shooterName: scoreData.shooterName || 'Unbekannter Schütze',
          teamName: scoreData.teamName || 'Unbekanntes Team',
          gender: scoreData.shooterGender === 'female' ? 'female' : scoreData.shooterGender === 'male' ? 'male' : 'unbekannt',
          results: {},
          totalScore: 0,
          roundsShot: 0,
          averageScore: 0
        });
      }
      const shooter = shootersMap.get(schluessel)!;
      const durchgang = Number(scoreData.durchgang);
      // 0 Ringe ist ein gültiges Ergebnis; nur fehlende/ungültige Werte werden übersprungen
      if (Number.isFinite(durchgang) && durchgang > 0 && istRinge(scoreData.totalRinge)) {
        shooter.results[`dg${durchgang}`] = scoreData.totalRinge;
      }
    });
  }

  return Array.from(shootersMap.values()).map(shooter => {
    const werte = Object.values(shooter.results).filter(istRinge);
    shooter.roundsShot = werte.length;
    shooter.totalScore = werte.reduce((a, b) => a + b, 0);
    shooter.averageScore = shooter.roundsShot > 0 ? shooter.totalScore / shooter.roundsShot : 0;
    return shooter;
  });
}

export interface TeamComparisonResult {
  teams: TeamComparisonData[];
  /** Teams, die nicht ausgewertet werden konnten (z. B. ohne Liga). Nie still übersprungen. */
  warnungen: string[];
}

export async function fetchTeamComparisonDataMitWarnungen(
  seasonId: string,
  leagueId?: string
): Promise<TeamComparisonResult> {
  const competitionYear = await ladeSaisonJahr(seasonId);

  const leaguesSnapshot = await getDocsRobust(
    query(collection(db, 'rwk_leagues'), where('seasonId', '==', seasonId))
  );
  const leaguesMap = new Map(leaguesSnapshot.docs.map(d => [d.id, d.data()]));

  const teamsQuery = leagueId && leagueId !== 'all'
    ? query(collection(db, 'rwk_teams'), where('seasonId', '==', seasonId), where('leagueId', '==', leagueId))
    : query(collection(db, 'rwk_teams'), where('seasonId', '==', seasonId));
  const teamsSnapshot = await getDocsRobust(teamsQuery);

  const warnungen: string[] = [];
  const teamsMitCollection: { id: string; data: any; collection: string; leagueName: string; leagueType: string }[] = [];
  for (const teamDoc of teamsSnapshot.docs) {
    const teamData = teamDoc.data();
    const teamName = teamData.name || teamDoc.id;
    const leagueData = leaguesMap.get(teamData.leagueId);
    if (!leagueData) {
      warnungen.push(`${teamName}: keine Liga gefunden`);
      continue;
    }
    if (!leagueData.type) {
      warnungen.push(`${teamName}: Liga "${leagueData.name ?? teamData.leagueId}" hat keinen Disziplin-Typ`);
      continue;
    }
    try {
      bestimmeDurchgangszahl(leagueData.type);
    } catch {
      warnungen.push(`${teamName}: Durchgangszahl für Disziplin "${leagueData.type}" unbekannt`);
      continue;
    }
    teamsMitCollection.push({
      id: teamDoc.id,
      data: teamData,
      collection: scoresCollectionFuer(competitionYear, leagueData.type),
      leagueName: teamData.leagueName || leagueData.name || 'Unbekannte Liga',
      leagueType: leagueData.type,
    });
  }

  // Pro Disziplin-Collection genau eine Abfrage, danach im Speicher nach teamId gruppieren
  const benoetigt = Array.from(new Set(teamsMitCollection.map(t => t.collection)));
  const scoresJeCollection = new Map<string, Map<string, ScoreEntry[]>>();
  const [substitutions] = await Promise.all([
    mitWiederholung(() => SubstitutionService.loadSubstitutionsStrikt(competitionYear)),
    ...benoetigt.map(async name => {
      const snap = await getDocsRobust(
        query(collection(db, name), where('competitionYear', '==', competitionYear))
      );
      const proTeam = new Map<string, ScoreEntry[]>();
      snap.forEach(scoreDoc => {
        const sc = { id: scoreDoc.id, ...scoreDoc.data() } as ScoreEntry;
        if (!sc.teamId) return;
        const liste = proTeam.get(sc.teamId) ?? [];
        liste.push(sc);
        proTeam.set(sc.teamId, liste);
      });
      scoresJeCollection.set(name, proTeam);
    }),
  ]);

  // Gleiche Berechnung wie die RWK-Tabelle (TeamCalculationService): Duplikate entfernen,
  // Ersatzschützen berücksichtigen, je Durchgang die besten 3, nur vollständige Durchgänge.
  const teams: TeamComparisonData[] = teamsMitCollection.map(t => {
    const teamScores = scoresJeCollection.get(t.collection)?.get(t.id) ?? [];
    const ergebnis = TeamCalculationService.calculateTeamResults(
      t.id,
      teamScores,
      bestimmeDurchgangszahl(t.leagueType),
      substitutions as Map<string, SubstitutionInfo>,
      t.data.name,
      // wie die Tabelle: Einzelwertung (1-2 Schützen) wertet die gemeldete Anzahl
      wertungsSchuetzenFuer(t.data.shooterIds)
    );
    return {
      teamId: t.id,
      teamName: t.data.name || 'Unbekanntes Team',
      leagueName: t.leagueName,
      totalScore: ergebnis.totalScore,
      roundsShot: ergebnis.numScoredRounds,
      averageScore: ergebnis.numScoredRounds > 0 ? ergebnis.totalScore / ergebnis.numScoredRounds : 0,
      // Weniger als 3 Schützen = Einzelwertung (außer Wertung), zählt nicht in Mannschafts-Kennzahlen
      anzahlSchuetzen: Array.isArray(t.data.shooterIds) ? t.data.shooterIds.length : undefined,
      ausserKonkurrenz: t.data.outOfCompetition === true,
    };
  });
  return { teams, warnungen };
}

export async function fetchTeamComparisonData(
  seasonId: string,
  leagueId?: string
): Promise<TeamComparisonData[]> {
  return (await fetchTeamComparisonDataMitWarnungen(seasonId, leagueId)).teams;
}

export async function fetchGenderDistributionData(
  seasonId: string,
  leagueId?: string,
  clubId?: string
): Promise<GenderDistributionData> {
  const competitionYear = await ladeSaisonJahr(seasonId);
  const collections = await ermittleCollections(competitionYear, leagueId);
  const nurLiga = !!leagueId && leagueId !== 'all';

  const snapshots = await Promise.all(collections.map(name => {
    const constraints = [where('competitionYear', '==', competitionYear)];
    if (nurLiga) constraints.push(where('leagueId', '==', leagueId));
    return getDocsRobust(query(collection(db, name), ...constraints));
  }));

  // Je Schütze zählt eine Person (auch bei mehreren Disziplinen)
  const geschlechter = new Map<string, 'male' | 'female' | 'unbekannt'>();
  for (const snap of snapshots) {
    snap.forEach(scoreDoc => {
      const s = scoreDoc.data();
      if (!s.shooterId) return;
      if (clubId && clubId !== 'all' && clubId !== s.clubId) return;
      const g = s.shooterGender === 'female' ? 'female' : s.shooterGender === 'male' ? 'male' : 'unbekannt';
      const bisher = geschlechter.get(s.shooterId);
      if (!bisher || bisher === 'unbekannt') geschlechter.set(s.shooterId, g);
    });
  }

  const ergebnis: GenderDistributionData = { male: 0, female: 0, unbekannt: 0 };
  geschlechter.forEach(g => { ergebnis[g]++; });
  return ergebnis;
}

export async function fetchSeasons() {
  const snapshot = await getDocsRobust(
    query(
      collection(db, 'seasons'),
      where('status', 'in', ['Laufend', 'Abgeschlossen']),
      orderBy('competitionYear', 'desc')
    )
  );
  return snapshot.docs.map(doc => ({
    id: doc.id,
    name: doc.data().name,
    year: doc.data().competitionYear,
    status: doc.data().status
  }));
}

export async function fetchLeagues(seasonId: string) {
  const seasonDoc = await getDocsRobust(
    query(collection(db, 'seasons'), where('__name__', '==', seasonId))
  );
  if (seasonDoc.empty) return [];

  const seasonData = seasonDoc.docs[0].data();
  if (seasonData.status !== 'Laufend' && seasonData.status !== 'Abgeschlossen') return [];

  const snapshot = await getDocsRobust(
    query(collection(db, 'rwk_leagues'), where('seasonId', '==', seasonId), orderBy('order', 'asc'))
  );
  return snapshot.docs.map(doc => ({
    id: doc.id,
    name: doc.data().name,
    type: doc.data().type
  }));
}

export async function fetchClubs() {
  const snapshot = await getDocsRobust(
    query(collection(db, 'clubs'), orderBy('name', 'asc'))
  );
  return snapshot.docs.map(doc => ({
    id: doc.id,
    name: doc.data().name,
    shortName: doc.data().shortName
  }));
}
