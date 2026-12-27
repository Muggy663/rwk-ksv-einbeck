// src/lib/services/season-transition-service.ts
import { db } from '@/lib/firebase/config';
import { logError, logWarn, logDebug } from '@/lib/utils/secure-logger';
import { collection, query, where, doc, writeBatch, getDocFromServer } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { planNewSeason, seasonDocId } from '@/lib/utils/season-plan';
import { inBloecke } from '@/lib/utils/batch-chunks';
import { SubstitutionService } from './substitution-service';
import { TeamCalculationService } from './team-calculation-service';
import { getDisciplineCategory } from '@/types/rwk';
import { getSeasonSpecificScoresCollection } from '@/lib/utils/collection-names';
import { bestimmeDurchgangszahl } from '@/app/rwk-tabellen/_lib/durchgaenge';
import { mitWiederholung } from '@/lib/utils/retry';

export interface TeamStanding {
  teamId: string;
  teamName: string;
  clubId: string;
  clubName: string;
  leagueId: string;
  leagueName: string;
  position: number;
  totalScore: number;
  averageScore: number;
  roundsPlayed: number;
}

export interface PromotionRelegationRule {
  teamId: string;
  teamName: string;
  clubName: string;
  currentLeague: string;
  currentPosition: number;
  action: 'promote' | 'relegate' | 'stay' | 'compare';
  targetLeague?: string;
  reason: string;
  confirmed: boolean;
  compareWith?: {
    teamId: string;
    teamName: string;
    league: string;
    position: number;
    score: number;
  };
}

/**
 * Berechnet die aktuellen Tabellenstände für eine Liga
 */
export async function calculateLeagueStandings(leagueId: string, competitionYear: number): Promise<TeamStanding[]> {
  try {
    // Teams der Liga laden (nur Mannschaften, keine Einzelschützen)
    const teamsQuery = query(
      collection(db, 'rwk_teams'),
      where('leagueId', '==', leagueId),
      where('competitionYear', '==', competitionYear)
    );
    const teamsSnapshot = await getDocsRobust(teamsQuery);
    
    // Filtere Einzelschützen aus (Teams ohne shooterIds oder mit weniger als 3 Schützen)
    const mannschaftsTeams = teamsSnapshot.docs.filter(doc => {
      const team = doc.data();
      const shooterCount = team.shooterIds?.length || 0;
      if (team.outOfCompetition === true) return false; // außer Konkurrenz: wie in der Tabelle ohne Platz
      if (String(team.name || '').toLowerCase().includes('einzel')) return false; // Einzelmeldung
      return shooterCount >= 3; // Nur echte Mannschaften (mind. 3 Schützen)
    });
    
    // Clubs für Namen laden
    const clubsQuery = query(collection(db, 'clubs'));
    const clubsSnapshot = await getDocsRobust(clubsQuery);
    const clubsMap = new Map();
    clubsSnapshot.docs.forEach(doc => {
      clubsMap.set(doc.id, doc.data().name);
    });

    // Liga-Info laden
    const leagueDoc = await getDocsRobust(query(collection(db, 'rwk_leagues'), where('__name__', '==', leagueId)));
    const leagueData = leagueDoc.docs[0]?.data();
    const leagueName = leagueData?.name || 'Unbekannte Liga';

    const standings: TeamStanding[] = [];
    // Ersatzschützen einmal und strikt laden: eine still leere Liste würde Platzierungen verfälschen
    const substitutions = await mitWiederholung(() => SubstitutionService.loadSubstitutionsStrikt(competitionYear));

    for (const teamDoc of mannschaftsTeams) {
      const team = teamDoc.data();
      
      // Verwende leagueType vom Team, nicht seasonType!
      const teamLeagueType = team.leagueType || leagueData?.type || 'KKG';
      
      // Gleiche Namensbildung und Durchgangszahl wie Tabellen und Ergebniseingabe
      // (bisher eigene Liste ohne LGS -> Freihand-Mannschaften wurden aus _KK gelesen; fest 5 Durchgänge).
      const collectionName = getSeasonSpecificScoresCollection(competitionYear, teamLeagueType);
      const numRoundsForCompetition = bestimmeDurchgangszahl(teamLeagueType);
      
      logDebug(`Team ${team.name}: Collection ${collectionName} (LeagueType: ${teamLeagueType})`);
      
      // Ergebnisse für das Team laden
      const scoresQuery = query(
        collection(db, collectionName),
        where('teamId', '==', teamDoc.id)
      );
      const scoresSnapshot = await getDocsRobust(scoresQuery);
      const teamScoresRaw = scoresSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as unknown as import('@/types/rwk').ScoreEntry[];
      
      logDebug(`Team ${team.name}: ${teamScoresRaw.length} Ergebnisse`);
      
      const teamScores = teamScoresRaw;
      
      // Team-Berechnung über zentralen Service
      const calculationResult = TeamCalculationService.calculateTeamResults(
        teamDoc.id,
        teamScores,
        numRoundsForCompetition,
        substitutions,
        team.name
      );
      
      // Warnings ausgeben falls vorhanden
      if (calculationResult.warnings.length > 0) {
        logWarn(`Team ${team.name}`, { warnings: calculationResult.warnings });
      }
      
      // Debug-Ausgabe
      logDebug(`Team ${team.name}: GESAMT = ${calculationResult.totalScore} Ringe (${calculationResult.numScoredRounds} Durchgänge, Schnitt ${calculationResult.averageScore})`);
      
      const totalScore = calculationResult.totalScore;
      const averageScore = calculationResult.averageScore || 0;
      const roundsPlayed = calculationResult.numScoredRounds;

      standings.push({
        teamId: teamDoc.id,
        teamName: team.name,
        clubId: team.clubId,
        clubName: clubsMap.get(team.clubId) || 'Unbekannt',
        leagueId,
        leagueName,
        position: 0, // Wird nach Sortierung gesetzt
        totalScore,
        averageScore,
        roundsPlayed
      });
    }

    // Nach Gesamtergebnis sortieren (höchste zuerst)
    // Gleichstand wie in der Tabelle: Schnitt, dann Vereins- und Mannschaftsname
    standings.sort((a, b) =>
      b.totalScore - a.totalScore ||
      b.averageScore - a.averageScore ||
      a.clubName.localeCompare(b.clubName) ||
      String(a.teamName || '').localeCompare(String(b.teamName || ''))
    );
    
    // Positionen setzen
    standings.forEach((team, index) => {
      team.position = index + 1;
    });

    return standings;
  } catch (error) {
    logError('Error calculating league standings:', error);
    throw error;
  }
}

/**
 * Bestimmt, ob eine Liga eine "offene Klasse" ohne Auf-/Abstieg ist.
 * Laut RWK-Ordnung §6/§16: LG Freihand, Luftpistole (LP/LPA) und KK-Sportpistole
 * sind offene Klassen. LG AUFLAGE (LGA) und KK-Gewehr Auflage (Ligen mit
 * Kreisoberliga/Kreisliga/Kreisklassen) haben SEHR WOHL Auf-/Abstieg.
 *
 * Wichtig: Nicht allein am Namen "luftgewehr" festmachen — sonst würde die
 * LG-Auflage-Liga fälschlich als offene Klasse behandelt.
 */
export function istOffeneKlasse(league: { type?: string; name?: string } | null | undefined): boolean {
  if (!league) return false;
  const type = (league.type || '').toUpperCase();
  const name = (league.name || '').toLowerCase();

  // Auflage-Ligen haben immer Auf-/Abstieg (Kreisoberliga/Kreisliga/Kreisklassen).
  const istAuflage = type === 'LGA' || type === 'LPA' || name.includes('auflage');
  if (istAuflage) return false;

  // Echte offene Klassen: Luftgewehr Freihand, Luftpistole, KK-Sportpistole.
  if (type === 'LG' || type === 'LGS' || type === 'LP' || type === 'KKP') return true;
  if (name.includes('freihand')) return true;
  if (name.includes('pistole')) return true;

  return false;
}

/**
 * Generiert Auf-/Abstiegsvorschläge basierend auf RWK-Ordnung §16
 * Berücksichtigt Abmeldungen und Ligagrößen-Anpassungen
 */
export type AufAbstiegAction = 'promote' | 'relegate' | 'stay';

export interface AufAbstiegEntscheidung {
  action: AufAbstiegAction;
  reason: string;
}

export interface AufAbstiegInput {
  /** Platzierung des Teams in seiner Liga (1 = Meister). */
  position: number;
  /** Anzahl Teams (wertbare Mannschaften) in der Liga. */
  totalTeams: number;
  /** Gesamtringe des Teams. */
  totalScore: number;
  /** Ist die aktuelle Liga eine offene Klasse (kein Auf-/Abstieg)? */
  istOffen: boolean;
  /** Ist die aktuelle Liga die höchste Kreisliga (Kreisoberliga)? */
  istHoechsteLiga: boolean;
  /** Ist die aktuelle Liga die niedrigste Liga (2. Kreisklasse)? */
  istNiedrigsteLiga: boolean;
  /** Gibt es eine direkt höhere Liga? */
  hatHoehereLiga: boolean;
  /** Gibt es eine direkt niedrigere Liga? */
  hatNiedrigereLiga: boolean;
  /** Wurde das Team nach Meldeschluss abgemeldet? */
  abgemeldet: boolean;
  /** Ringe des Vorletzten der höheren Liga (für den Zweiten-Vergleich), falls vorhanden. */
  ringeVorletzterHoehere?: number | null;
  /** Ringe des Zweiten der niedrigeren Liga (für den Vorletzten-Vergleich), falls vorhanden. */
  ringeZweiterNiedrigere?: number | null;
  /** Anzahl Plätze, um die diese Liga verkleinert werden soll (0 = keine Verkleinerung). */
  sizeReduction: number;
}

/**
 * Reine Entscheidungslogik für Auf-/Abstieg EINES Teams nach RWK-Ordnung §16.
 * Enthält keinerlei Firebase-Zugriff und ist damit vollständig unit-testbar.
 *
 * Regeln:
 *   - Abmeldung nach Meldeschluss      -> automatischer Abstieg (sofern niedrigere Liga existiert).
 *   - Meister (Platz 1)                -> Aufstieg, außer offene Klasse / höchste Liga.
 *   - Letzter (Platz = totalTeams)     -> Abstieg, außer offene Klasse / niedrigste Liga.
 *   - Zweiter (Platz 2)                -> Aufstieg, wenn Ringe > Vorletzter der höheren Liga.
 *   - Vorletzter (Platz totalTeams-1)  -> Abstieg, wenn Ringe <= Zweiter der niedrigeren Liga.
 *   - Ligaverkleinerung                -> zusätzliche Absteiger von unten.
 * Gleichstand wird zugunsten des höherklassigen Teams ausgelegt (striktes >).
 */
export function ermittleTeamAufAbstieg(input: AufAbstiegInput): AufAbstiegEntscheidung {
  const {
    position, totalTeams, totalScore, istOffen, istHoechsteLiga, istNiedrigsteLiga,
    hatHoehereLiga, hatNiedrigereLiga, abgemeldet, ringeVorletzterHoehere,
    ringeZweiterNiedrigere, sizeReduction,
  } = input;

  // Abmeldung hat Vorrang vor allem anderen.
  if (abgemeldet) {
    return hatNiedrigereLiga
      ? { action: 'relegate', reason: 'Nach Meldeschluss abgemeldet - steigt automatisch ab (RWK-Ordnung §16)' }
      : { action: 'stay', reason: 'Nach Meldeschluss abgemeldet - verbleibt (niedrigste Liga)' };
  }

  // Meister
  if (position === 1) {
    if (istOffen) return { action: 'stay', reason: 'Meister - verbleibt (offene Gruppe, keine Auf-/Abstiege)' };
    if (hatHoehereLiga && !istHoechsteLiga) return { action: 'promote', reason: 'Meister - steigt automatisch auf' };
    return { action: 'stay', reason: 'Meister - verbleibt (höchste Liga)' };
  }

  // Letzter
  if (position === totalTeams) {
    if (istOffen) return { action: 'stay', reason: 'Letzter Platz - verbleibt (offene Gruppe, keine Auf-/Abstiege)' };
    if (istNiedrigsteLiga) return { action: 'stay', reason: 'Letzter Platz - verbleibt (niedrigste Liga)' };
    if (hatNiedrigereLiga && sizeReduction === 0) return { action: 'relegate', reason: 'Letzter Platz - steigt automatisch ab' };
    if (sizeReduction > 0) return { action: 'relegate', reason: `Letzter Platz - steigt ab (Ligaverkleinerung um ${sizeReduction} Teams)` };
    return { action: 'stay', reason: 'Letzter Platz - verbleibt (niedrigste Liga)' };
  }

  // Zweiter: Aufstieg bei besserem Ergebnis als Vorletzter der höheren Liga.
  if (position === 2 && hatHoehereLiga) {
    if (istOffen) return { action: 'stay', reason: 'Zweiter - verbleibt (offene Gruppe, keine Auf-/Abstiege)' };
    if (ringeVorletzterHoehere === null || ringeVorletzterHoehere === undefined) {
      return { action: 'stay', reason: 'Zweiter - verbleibt (kein Vergleichsteam gefunden)' };
    }
    if (totalScore > ringeVorletzterHoehere) {
      return { action: 'promote', reason: `Zweiter - steigt auf (${totalScore} > ${ringeVorletzterHoehere} Ringe)` };
    }
    return { action: 'stay', reason: `Zweiter - verbleibt (${totalScore} <= ${ringeVorletzterHoehere} Ringe)` };
  }

  // Vorletzter: Abstieg, wenn Zweiter der niedrigeren Liga besser/gleich ist (Kehrseite zum Zweiten).
  if (position === totalTeams - 1 && hatNiedrigereLiga) {
    if (istOffen) return { action: 'stay', reason: 'Vorletzter - verbleibt (offene Gruppe, keine Auf-/Abstiege)' };
    if (istNiedrigsteLiga) return { action: 'stay', reason: 'Vorletzter - verbleibt (niedrigste Liga)' };
    if (ringeZweiterNiedrigere === null || ringeZweiterNiedrigere === undefined) {
      return { action: 'stay', reason: 'Vorletzter - verbleibt (kein Vergleichsteam gefunden)' };
    }
    if (totalScore > ringeZweiterNiedrigere) {
      return { action: 'stay', reason: `Vorletzter - verbleibt (${totalScore} > ${ringeZweiterNiedrigere} Ringe)` };
    }
    return { action: 'relegate', reason: `Vorletzter - steigt ab (${totalScore} <= ${ringeZweiterNiedrigere} Ringe)` };
  }

  // Ligaverkleinerung: zusätzliche Absteiger von unten.
  if (sizeReduction > 0 && position > totalTeams - sizeReduction) {
    return { action: 'relegate', reason: `Platz ${position} - steigt ab (Ligaverkleinerung: ${sizeReduction} weniger Teams)` };
  }

  return { action: 'stay', reason: 'Verbleibt in aktueller Liga' };
}

export async function generatePromotionRelegationSuggestions(
  leagueId: string, 
  competitionYear: number,
  allLeagues: any[],
  withdrawnTeams: string[] = [], // Abgemeldete Teams
  targetLeagueSizes: Map<string, number> = new Map(), // Gewünschte Ligagrößen
  _newClubs: string[] = [] // Neue Vereine (starten in niedrigster Liga)
): Promise<PromotionRelegationRule[]> {
  try {
    const standings = await calculateLeagueStandings(leagueId, competitionYear);
    const currentLeague = allLeagues.find(l => l.id === leagueId);
    
    if (!currentLeague || standings.length === 0) {
      return [];
    }

    const suggestions: PromotionRelegationRule[] = [];
    const totalTeams = standings.length;

    // Ligen nach Hierarchie sortieren (order-Feld)
    const sortedLeagues = [...allLeagues].sort((a, b) => (a.order || 0) - (b.order || 0));
    const currentLeagueIndex = sortedLeagues.findIndex(l => l.id === leagueId);
    
    const higherLeague = currentLeagueIndex > 0 ? sortedLeagues[currentLeagueIndex - 1] : null;
    const lowerLeague = currentLeagueIndex < sortedLeagues.length - 1 ? sortedLeagues[currentLeagueIndex + 1] : null;

    // Prüfe auf Abmeldungen in dieser Liga
    const withdrawnInThisLeague = standings.filter(team => withdrawnTeams.includes(team.teamId));

    const targetSize = targetLeagueSizes.get(leagueId) || totalTeams;
    const sizeReduction = totalTeams - targetSize;

    // Pre-load league standings for comparisons to avoid repeated queries
    const higherLeagueStandings = higherLeague ? await calculateLeagueStandings(higherLeague.id, competitionYear) : [];
    const lowerLeagueStandings = lowerLeague ? await calculateLeagueStandings(lowerLeague.id, competitionYear) : [];

    // Hinweis: Das AUFFÜLLEN unterbesetzter Ligen nach Abmeldungen passiert bewusst
    // NICHT hier, sondern über berechneLigaAusgleich (ringstärkste Mannschaft der
    // Liga darunter rückt nach) + den manuellen Einteilungs-Editor. Die RWK-Ordnung
    // behandelt Abmeldung/Bezirks-Rückkehrer als Ermessensfälle des RWK-Leiters.

    for (const team of standings) {
      // Reine Entscheidungslogik (testbar) – ohne Firebase.
      const penultimateHigher = higherLeagueStandings.find(t => t.position === higherLeagueStandings.length - 1);
      const secondLower = lowerLeagueStandings.find(t => t.position === 2);
      const entscheidung = ermittleTeamAufAbstieg({
        position: team.position,
        totalTeams,
        totalScore: team.totalScore,
        istOffen: istOffeneKlasse(currentLeague),
        istHoechsteLiga: currentLeague.name.includes('Kreisoberliga'),
        istNiedrigsteLiga: currentLeague.name.toLowerCase().includes('2. kreisklasse'),
        hatHoehereLiga: !!higherLeague,
        hatNiedrigereLiga: !!lowerLeague,
        abgemeldet: withdrawnTeams.includes(team.teamId),
        ringeVorletzterHoehere: penultimateHigher?.totalScore ?? null,
        ringeZweiterNiedrigere: secondLower?.totalScore ?? null,
        sizeReduction,
      });

      const action = entscheidung.action;
      const reason = entscheidung.reason;
      const targetLeague =
        action === 'promote' ? higherLeague?.name :
        action === 'relegate' ? lowerLeague?.name :
        undefined;

      suggestions.push({
        teamId: team.teamId,
        teamName: team.teamName,
        clubName: team.clubName,
        currentLeague: currentLeague.name,
        currentPosition: team.position,
        action,
        targetLeague,
        reason,
        confirmed: false
      });
    }
    
    // Zusätzliche Hinweise für Liga-Anpassungen
    if (withdrawnInThisLeague.length > 0) {
      logDebug(`Liga ${currentLeague.name}: ${withdrawnInThisLeague.length} Teams abgemeldet`);
    }
    if (sizeReduction > 0) {
      logDebug(`Liga ${currentLeague.name}: Verkleinerung um ${sizeReduction} Teams geplant`);
    }

    return suggestions;
  } catch (error) {
    logError('Error generating promotion/relegation suggestions:', error);
    throw error;
  }
}

/**
 * Erstellt eine neue Saison basierend auf einer bestehenden
 * Berücksichtigt neue Vereine (RWK-Ordnung §7)
 */
export async function createNewSeason(
  sourceSeasonId: string,
  targetYear: number,
  targetType: 'KK' | 'LD',
  newClubs: string[] = [] // Neue Vereine, die in niedrigster Liga starten
): Promise<string> {
  try {
    const seasonId = seasonDocId(targetYear, targetType);

    // 1. Existenzprüfung gegen den SERVER (nicht Cache): vorhandene Saison nie erneut anlegen
    const seasonRef = doc(db, 'seasons', seasonId);
    const existing = await getDocFromServer(seasonRef);
    if (existing.exists()) {
      throw new Error(`Die Saison ${seasonId} existiert bereits. Es wurde nichts angelegt.`);
    }
    const sameYearType = await getDocsRobust(
      query(collection(db, 'seasons'), where('competitionYear', '==', targetYear), where('type', '==', targetType))
    );
    if (!sameYearType.empty) {
      throw new Error(`Für ${targetYear} (${targetType}) existiert bereits eine Saison. Es wurde nichts angelegt.`);
    }

    // 2. Quelldaten vom Server laden; leere Quelle = Abbruch (Plan prüft das)
    const sourceLeaguesSnapshot = await getDocsRobust(
      query(collection(db, 'rwk_leagues'), where('seasonId', '==', sourceSeasonId))
    );
    const sourceTeamsSnapshot = await getDocsRobust(
      query(collection(db, 'rwk_teams'), where('seasonId', '==', sourceSeasonId))
    );

    // Namen komplett neuer Vereine vom Server (Fehler werden nicht durch Ersatzwerte versteckt)
    const clubNames: Record<string, string> = {};
    for (const clubId of newClubs) {
      if (sourceTeamsSnapshot.docs.some(d => d.data().clubId === clubId)) continue;
      const clubDoc = await getDocFromServer(doc(db, 'clubs', clubId));
      if (!clubDoc.exists()) throw new Error(`Neuer Verein ${clubId} wurde nicht gefunden. Es wurde nichts angelegt.`);
      clubNames[clubId] = clubDoc.data()?.name || 'Neuer Verein';
    }

    const plan = planNewSeason({
      sourceSeasonId,
      targetYear,
      targetType,
      newClubs,
      sourceLeagues: sourceLeaguesSnapshot.docs.map(d => ({ id: d.id, data: d.data() })),
      sourceTeams: sourceTeamsSnapshot.docs.map(d => ({ id: d.id, data: d.data() })),
      clubNames,
    });

    // 3. Schreiben in Blöcken zu 400; Saison-Dokument zuletzt (erst dann gilt die Saison als angelegt)
    let geschrieben = 0;
    try {
      for (const block of inBloecke(plan.childDocs)) {
        const batch = writeBatch(db);
        block.forEach(d => batch.set(doc(db, d.collection, d.id), d.data));
        await batch.commit();
        geschrieben += block.length;
      }
      const seasonBatch = writeBatch(db);
      seasonBatch.set(doc(db, plan.seasonDoc.collection, plan.seasonDoc.id), plan.seasonDoc.data);
      await seasonBatch.commit();
    } catch (writeError) {
      throw new Error(
        `Die Saison wurde nur teilweise angelegt (${geschrieben} von ${plan.childDocs.length} Ligen/Mannschaften geschrieben, Saison-Dokument fehlt). ` +
        `Bitte den Vorgang wiederholen: es werden feste IDs verwendet, es entstehen keine Duplikate. Ursache: ${writeError instanceof Error ? writeError.message : String(writeError)}`
      );
    }
    return plan.seasonId;
  } catch (error) {
    logError('Error creating new season:', error);
    throw new Error(`Neue Saison konnte nicht angelegt werden: ${error instanceof Error ? error.message : String(error)}`);
  }
}
export interface ApplyResult {
  moved: number;                 // erfolgreich verschobene Teams
  skipped: string[];             // Vorschläge, die nicht angewendet werden konnten (mit Grund)
}

/**
 * Wendet bestätigte Auf-/Abstiegsvorschläge auf die ZIEL-Saison an.
 *
 * Voraussetzung: Die Ziel-Saison wurde per createNewSeason erstellt, d. h. ihre
 * Teams tragen `sourceTeamId` (Verweis auf das Team der Quell-Saison) und stehen
 * zunächst in derselben Liga wie in der Vorsaison. Diese Funktion verschiebt die
 * bestätigten Teams um genau eine Liga-Stufe (Rang über `order`):
 *   promote  -> nächsthöhere Liga (order - 1)
 *   relegate -> nächstniedrigere Liga (order + 1)
 *
 * Matching:
 *   Team    : Ziel-Team mit sourceTeamId === suggestion.teamId
 *   Zielliga: Nachbarliga über order (nicht über den Namen, robuster)
 */
export async function applyPromotionRelegation(
  suggestions: PromotionRelegationRule[],
  targetSeasonId: string
): Promise<ApplyResult> {
  if (!targetSeasonId) {
    throw new Error('Keine Ziel-Saison angegeben.');
  }

  try {
    // Alle bestätigten Vorschläge (auch 'stay'): Verbleiber müssen ebenfalls ihrer
    // (Vorjahres-)Liga zugeordnet werden, falls das gemeldete Team noch keine hat.
    const confirmed = suggestions.filter((s) => s.confirmed);
    const result: ApplyResult = { moved: 0, skipped: [] };
    if (confirmed.length === 0) {
      return result;
    }

    // Ziel-Ligen laden (nach order sortiert = höchste zuerst)
    const leaguesSnap = await getDocsRobust(
      query(collection(db, 'rwk_leagues'), where('seasonId', '==', targetSeasonId))
    );
    if (leaguesSnap.empty) {
      throw new Error('Die Ziel-Saison enthält keine Ligen (oder sie konnten nicht geladen werden). Es wurde nichts geändert.');
    }
    const targetLeagues = leaguesSnap.docs
      .map((d) => ({ id: d.id, name: (d.data() as any).name as string, type: (d.data() as any).type as string, order: (d.data() as any).order ?? 0 }))
      .sort((a, b) => a.order - b.order);

    // Ziel-Liga per Name finden (für Vorjahres-Startpunkt, wenn Team noch keine Liga hat).
    // Robust gegen unterschiedliche Schreibweisen zwischen den Saisons:
    //  - alle Leerzeichen entfernen ("2. Kreisklasse" vs. "2.Kreisklasse")
    //  - gängige Disziplin-Synonyme angleichen ("Luftgewehr Freihand" vs. "LG Freihand",
    //    "Luftpistole" vs. "LP" etc.), damit der Name-Vergleich nicht an der
    //    Ausschreibung scheitert.
    const normLiga = (n?: string) =>
      (n || '')
        .toLowerCase()
        .replace(/luftgewehr\s*freihand/g, 'lgfreihand')
        .replace(/\blgf?\b\s*freihand/g, 'lgfreihand')
        .replace(/luftgewehr\s*auflage/g, 'lgauflage')
        .replace(/luftpistole/g, 'lp')
        .replace(/\s+/g, '');
    const ligaByName = new Map(targetLeagues.map((l) => [normLiga(l.name), l]));

    // Disziplin-Kategorie (KK vs. LG/LP) einer Liga, damit Auf-/Abstieg nur
    // innerhalb derselben Disziplin erfolgt und nicht versehentlich in eine
    // benachbarte Liga einer anderen Disziplin springt.
    const kategorie = (type?: string): string => getDisciplineCategory(type as any) || 'unbekannt';

    // Ziel-Teams laden. Es werden AUSSCHLIESSLICH die real in der Ziel-Saison
    // vorhandenen (= gemeldeten) Mannschaften berücksichtigt. Diese Funktion
    // aktualisiert nur deren Liga-Zuordnung (update) — sie legt KEINE Teams an
    // und löscht keine. Nicht gemeldete Vorjahres-Teams werden übersprungen.
    const teamsSnap = await getDocsRobust(
      query(collection(db, 'rwk_teams'), where('seasonId', '==', targetSeasonId))
    );
    // Nur echte Mannschaften (>=3 Schützen) — Einzelschützen ignorieren.
    // previousOrder = Liga-Rang der Vorsaison (nur bei per Saisonwechsel erzeugten
    // Teams gesetzt); wird als stabiler, idempotenter Startpunkt bevorzugt.
    interface ZielTeam { docId: string; leagueId: string | null; previousOrder: number | null; name: string; clubId: string; leagueType: string | null }
    const bySourceId = new Map<string, ZielTeam>();       // primär: sourceTeamId-Verweis
    const byNameCat = new Map<string, ZielTeam>();         // Fallback: Name + Disziplin-Kategorie (LGA/LGS=LG, LP=..)
    const alleZielTeams: ZielTeam[] = [];                  // für die Vereins-Rangfolge-Korrektur
    // Robuste Mannschaftsnamen-Normalisierung für den Fallback-Abgleich zwischen den
    // Saisons: gleicht typische Schreibvarianten an, damit z. B.
    // "SSC Avendshausen eV. I" und "SSC Avendshausen e.V. I" als gleich gelten.
    //  - "e.V."/"eV."/"e. V." -> "ev"
    //  - alle übrigen Punkte und Leerzeichen entfernen
    const normName = (n?: string) =>
      (n || '')
        .toLowerCase()
        // "e.V." / "eV." / "e. V." KOMPLETT entfernen (nur als eigenständiges Wort,
        // nicht mitten in einem Namen). Wichtig: eine Saison kann das Team mit,
        // die andere ohne "e.V." führen ("SC Naensen I" vs. "SC Naensen e.V. I") —
        // beide müssen gleich normalisieren. "Post SV ..." bleibt unberührt.
        .replace(/\be\.?\s*v\.?(?=\s|$)/g, ' ')
        .replace(/[.\s]/g, ''); // übrige Punkte und Leerzeichen entfernen
    // Feinere Disziplin-Unterscheidung als die Kategorie: Auflage (LGA) und Freihand
    // (LGS) gehören beide zur Kategorie "LG", müssen beim Abgleich aber getrennt
    // bleiben (ein Verein hat oft gleichnamige Teams in Auflage UND Freihand).
    const disziplinKey = (type?: string | null): string => {
      const t = (type || '').toUpperCase();
      if (['LGA'].includes(t)) return 'LG-AUFLAGE';
      if (['LGS', 'LG'].includes(t)) return 'LG-FREIHAND';
      if (['LP', 'LPA'].includes(t)) return 'LP';
      if (['KK', 'KKG'].includes(t)) return 'KK';
      if (t === 'KKP') return 'KKP';
      return kategorie(type as any); // Fallback
    };
    teamsSnap.docs.forEach((d) => {
      const data = d.data() as any;
      if ((data.shooterIds?.length || 0) < 3) return; // keine echte Mannschaft
      const eintrag: ZielTeam = {
        docId: d.id,
        leagueId: data.leagueId ?? null,
        previousOrder: typeof data.previousOrder === 'number' ? data.previousOrder : null,
        name: data.name || '',
        clubId: data.clubId || '',
        leagueType: data.leagueType ?? null,
      };
      if (data.sourceTeamId) bySourceId.set(data.sourceTeamId, eintrag);
      const nk = normName(data.name);
      // Primärer Fallback: Name + Disziplin (unterscheidet Auflage-/Freihand-/Pistolen-I)
      const catKey = `${nk}|${disziplinKey(data.leagueType)}`;
      if (nk && !byNameCat.has(catKey)) byNameCat.set(catKey, eintrag);
      alleZielTeams.push(eintrag);
    });

    // Finale Ligazuordnung je Team (docId -> Ziel-Liga). Wird erst NACH der
    // Vereins-Rangfolge-Korrektur in die DB geschrieben, damit beides zusammenpasst.
    type ZielLigaInfo = { id: string; name: string; type: string; order: number };
    const finaleZuordnung = new Map<string, ZielLigaInfo>();
    // Startwert = aktuelle leagueId jedes Teams (falls es nicht in den Vorschlägen vorkommt,
    // bleibt es dort stehen, wo es ist).
    for (const t of alleZielTeams) {
      if (t.leagueId) {
        const l = targetLeagues.find((x) => x.id === t.leagueId);
        if (l) finaleZuordnung.set(t.docId, { id: l.id, name: l.name, type: l.type, order: l.order });
      }
    }

    for (const s of confirmed) {
      // Disziplin der Vorjahresliga (aus dem Vorschlag) bestimmen, um bei Vereinen mit
      // gleichnamigen Teams (z. B. Auflage-I UND Freihand-I) das RICHTIGE Ziel-Team zu treffen.
      const vorjahresLiga = ligaByName.get(normLiga(s.currentLeague));
      const disziplinDerSuggestion = disziplinKey(vorjahresLiga?.type);
      // 1. Match über sourceTeamId (eindeutig, wenn Ziel-Saison per Saisonwechsel entstand)
      // 2. Match über Name + Disziplin (trennt Auflage/Freihand/Pistole sauber)
      // WICHTIG: KEIN reiner Namens-Fallback mehr! Der hat früher gleichnamige Teams
      // ÜBER Disziplingrenzen hinweg gematcht (z. B. LP-"SGi Einbeck I" auf den
      // LGA-Vorschlag) und dabei die Disziplin des Teams fälschlich umgestellt.
      const targetTeam =
        bySourceId.get(s.teamId) ||
        byNameCat.get(`${normName(s.teamName)}|${disziplinDerSuggestion}`);
      if (!targetTeam) {
        // Team der Vorsaison ist in der Ziel-Saison NICHT gemeldet -> nicht anfassen.
        result.skipped.push(`${s.teamName}: in Ziel-Saison nicht gemeldet – übersprungen`);
        continue;
      }
      // Sicherung: Team NIE über Disziplin-Grenzen verschieben. Stimmt die Disziplin
      // des gefundenen Ziel-Teams nicht mit der der Vorjahresliga überein, überspringen.
      if (disziplinKey(targetTeam.leagueType) !== disziplinDerSuggestion) {
        result.skipped.push(`${s.teamName}: Disziplin passt nicht – übersprungen`);
        continue;
      }
      // Start-Liga bestimmen — IMMER aus der Vorjahresangabe, NIE aus der bereits
      // gesetzten leagueId. Nur so ist das Anwenden idempotent: Egal wie oft man
      // klickt, es wird immer relativ zur Vorjahresliga (nicht zur schon bewegten
      // aktuellen Liga) gerechnet. Sonst würden Teams bei jedem Klick kumulativ
      // weiterwandern.
      //   1) previousOrder (Rang der Vorsaison, bei Saisonwechsel gesetzt) — stabilster Wert
      //   2) Fallback: Vorjahresliga-Name aus dem Vorschlag (currentLeague),
      //      da die Ligen in Quell- und Ziel-Saison gleich heißen.
      let startLiga =
        targetTeam.previousOrder !== null
          ? targetLeagues.find((l) => l.order === targetTeam.previousOrder)
          : ligaByName.get(normLiga(s.currentLeague));
      if (!startLiga) {
        // Letzter Fallback: Name aus dem Vorschlag, falls previousOrder ins Leere lief.
        startLiga = ligaByName.get(normLiga(s.currentLeague));
      }
      if (!startLiga) {
        // "Verbleibt" + Team hat bereits eine Liga (z. B. offene Klassen wie
        // Freihand/Pistole): kein Handlungsbedarf, kein Fehler — still überspringen.
        if (s.action === 'stay' && targetTeam.leagueId) {
          continue;
        }
        result.skipped.push(`${s.teamName}: Vorjahresliga „${s.currentLeague}" in Ziel-Saison nicht gefunden`);
        continue;
      }

      // Zielliga bestimmen
      let zielLiga = startLiga;
      if (s.action === 'promote' || s.action === 'relegate') {
        // Nächste Liga GLEICHER Disziplin-Kategorie in Auf-/Abstiegsrichtung.
        const cat = kategorie(startLiga.type);
        const kandidaten = targetLeagues.filter((l) => kategorie(l.type) === cat);
        const nachbar =
          s.action === 'promote'
            ? [...kandidaten].reverse().find((l) => l.order < startLiga!.order) // nächsthöhere Liga
            : kandidaten.find((l) => l.order > startLiga!.order);              // nächstniedrigere Liga
        if (!nachbar) {
          result.skipped.push(
            `${s.teamName}: keine ${s.action === 'promote' ? 'höhere' : 'niedrigere'} Liga vorhanden`
          );
          continue;
        }
        zielLiga = nachbar;
      }

      // Aus dem Auf-/Abstieg berechnete Zielliga in der Zuordnungs-Map vormerken
      // (noch nicht in die DB schreiben – erst nach der Rangfolge-Korrektur).
      finaleZuordnung.set(targetTeam.docId, { id: zielLiga.id, name: zielLiga.name, type: zielLiga.type, order: zielLiga.order });
      logDebug(`${s.action}: ${s.teamName} -> ${zielLiga.name}`);
    }

    // --- Vereins-Rangfolge-Korrektur ---------------------------------------
    // Regel: Innerhalb eines Vereins muss die Mannschaftsstärke die Liga-Reihenfolge
    // bestimmen — I mindestens so hoch wie II, II wie III usw. Da Vereine immer mit I
    // beginnend melden, wird das durchgesetzt, indem pro Verein UND Disziplin
    // (Auflage/Freihand/Pistole getrennt!) die belegten Ligen nach Rang (höchste
    // zuerst) den Mannschaften nach Römerzahl zugewiesen werden (I -> höchste belegte
    // Liga, II -> nächste usw.). Reiner Platztausch — es entstehen keine neuen Belegungen.
    const roemToNum: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
    const roemischeStaerke = (name: string): number => {
      const m = name.trim().match(/\b(IV|V|III|II|I)\s*$/); // Endung I..V (längere zuerst)
      return m ? (roemToNum[m[1]] ?? 99) : 99;
    };
    // Gruppieren nach clubId + Disziplin (LGA/LGS/LP getrennt, sonst würden Auflage-I
    // und Freihand-I fälschlich gegeneinander getauscht).
    const gruppen = new Map<string, ZielTeam[]>();
    for (const t of alleZielTeams) {
      const zuord = finaleZuordnung.get(t.docId);
      if (!zuord) continue;                       // Team ohne Liga -> nicht einbeziehen
      if (roemischeStaerke(t.name) === 99) continue; // kein I..V-Suffix (z. B. Einzel) -> ignorieren
      const key = `${t.clubId}|${disziplinKey(zuord.type)}`;
      if (!gruppen.has(key)) gruppen.set(key, []);
      gruppen.get(key)!.push(t);
    }
    for (const teams of gruppen.values()) {
      if (teams.length < 2) continue;
      // Die von dieser Vereinsgruppe belegten Ligen, aufsteigend nach Rang (order).
      // Mehrfach belegte Ligen bleiben mehrfach enthalten — dadurch dürfen I und II
      // in DERSELBEN Liga stehen (ihre beiden Einträge sind dann identisch).
      const belegteLigen = teams
        .map((t) => finaleZuordnung.get(t.docId)!)
        .sort((a, b) => a.order - b.order);
      // Mannschaften nach Römerzahl aufsteigend (I, II, III …).
      const nachStaerke = [...teams].sort((a, b) => roemischeStaerke(a.name) - roemischeStaerke(b.name));
      // I bekommt die höchste belegte Liga, II die nächste usw. Regel: I nie TIEFER
      // als II. Stehen sie schon korrekt (auch gemeinsam in einer Liga), ändert sich
      // nichts; nur wenn eine höhere Römerzahl höher stünde als eine niedrigere, wird
      // getauscht.
      nachStaerke.forEach((t, i) => {
        finaleZuordnung.set(t.docId, belegteLigen[i]);
      });
    }
    // -----------------------------------------------------------------------

    // Änderungen schreiben: nur Teams, deren finale Liga von der aktuellen abweicht.
    const updates: { docId: string; data: Record<string, any> }[] = [];
    for (const t of alleZielTeams) {
      const ziel = finaleZuordnung.get(t.docId);
      if (!ziel) continue;
      if (t.leagueId === ziel.id) continue; // schon korrekt -> nichts tun (idempotent)
      // leagueType nur setzen, wenn das Team noch KEINE Disziplin hat. Vorhandene
      // Disziplin wird nie überschrieben (Schutz gegen versehentliche Umwidmung).
      const setType = !t.leagueType ? { leagueType: ziel.type } : {};
      updates.push({ docId: t.docId, data: { leagueId: ziel.id, ...setType } });
    }

    // Schreiben in Blöcken zu 400; moved zählt nur tatsächlich geschriebene Teams
    for (const block of inBloecke(updates)) {
      const batch = writeBatch(db);
      block.forEach(u => batch.update(doc(db, 'rwk_teams', u.docId), u.data));
      await batch.commit();
      result.moved += block.length;
    }
    return result;
  } catch (error) {
    logError('Error applying promotion/relegation:', error);
    throw error;
  }
}




// ===========================================================================
// Ligagrößen-Ausgleich (deterministischer Vorschlag)
// ===========================================================================

export interface AusgleichTeam {
  docId: string;
  name: string;
  clubId: string;
  leagueId: string | null;   // aktuelle Liga (nach Auf-/Abstieg); null = noch nicht zugewiesen
  leagueType: string | null; // Disziplin des Teams (für nicht zugewiesene LGA-Teams nötig)
  ringe: number | null;      // Vorjahres-Gesamtringe (null = neu / kein Vorjahr)
}
export interface AusgleichLiga {
  id: string;
  name: string;
  type: string;
  order: number;
}
export interface AusgleichVorschlag {
  docId: string;
  name: string;
  vonLigaId: string | null;
  nachLigaId: string;
  nachLigaName: string;
  grund: string;
}

/**
 * Berechnet einen Vorschlag, wie die LGA-Mannschaften auf die Ligen verteilt werden,
 * damit die Größen stimmen:
 *   - höchste Liga = 6, zweithöchste = 6
 *   - restliche Mannschaften möglichst gleichmäßig auf die übrigen Ligen (obere Klasse
 *     bekommt bei ungerader Zahl die zusätzliche Mannschaft)
 * Regeln:
 *   - Nachrücken/Absteigen nach Vorjahres-Ringzahl (stärkste rücken hoch, schwächste runter)
 *   - Neue Mannschaften ohne Vorjahr (ringe = null) gelten als schwächste -> bleiben unten
 *   - "I nie tiefer als II": ein Team wird nicht so verschoben, dass es unter einer
 *     höheren Römerzahl desselben Vereins landet
 *   - so wenige Verschiebungen wie möglich (es wird von der aktuellen Verteilung ausgegangen)
 *
 * Gibt NUR einen Vorschlag zurück (keine DB-Änderung).
 */
export function berechneLigaAusgleich(
  teams: AusgleichTeam[],
  ligen: AusgleichLiga[],
): AusgleichVorschlag[] {
  // Nur LGA-Auflage-Ligen mit Auf-/Abstieg berücksichtigen, aufsteigend nach order.
  const lgaLigen = ligen
    .filter((l) => (l.type || '').toUpperCase() === 'LGA')
    .sort((a, b) => a.order - b.order);
  if (lgaLigen.length < 2) return [];

  const roemToNum: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
  const staerke = (name: string): number => {
    const m = name.trim().match(/\b(IV|V|III|II|I)\s*$/);
    return m ? (roemToNum[m[1]] ?? 99) : 99;
  };

  // LGA-Teams: entweder bereits einer LGA-Liga zugeordnet ODER als LGA gemeldet, aber
  // noch ohne Liga ("Nicht zugewiesen"). Letztere sind i.d.R. neue Mannschaften und
  // müssen mitgezählt und einsortiert werden.
  const lgaLigaIds = new Set(lgaLigen.map((l) => l.id));
  const lgaTeams = teams.filter(
    (t) => (t.leagueId && lgaLigaIds.has(t.leagueId)) || (!t.leagueId && (t.leagueType || '').toUpperCase() === 'LGA')
  );
  const anzahl = lgaTeams.length;
  if (anzahl === 0) return [];

  // Zielgrößen bestimmen
  const zielGroessen: number[] = new Array(lgaLigen.length).fill(0);
  let rest = anzahl;
  // Die obersten beiden Ligen: je 6 (aber nicht mehr als vorhanden)
  for (let i = 0; i < lgaLigen.length && i < 2; i++) {
    const g = Math.min(6, rest);
    zielGroessen[i] = g;
    rest -= g;
  }
  // Restliche Ligen: gleichmäßig, obere bekommen bei Rest die zusätzliche(n)
  const uebrigeLigen = lgaLigen.length - 2;
  if (uebrigeLigen > 0 && rest > 0) {
    const basis = Math.floor(rest / uebrigeLigen);
    let extra = rest - basis * uebrigeLigen;
    for (let i = 2; i < lgaLigen.length; i++) {
      zielGroessen[i] = basis + (extra > 0 ? 1 : 0);
      if (extra > 0) extra--;
    }
  } else if (uebrigeLigen === 0 && rest > 0) {
    // Nur zwei Ligen vorhanden -> Rest kommt in die zweite
    zielGroessen[1] += rest;
  }

  // Aktuelle Zuordnung: Liga-Index je Team
  const ligaIndex = new Map<string, number>(lgaLigen.map((l, i) => [l.id, i]));
  // Arbeitsstruktur: pro Liga-Index eine Liste von Teams.
  // Nicht zugewiesene LGA-Teams (leagueId = null) starten in der untersten Liga.
  const belegung: AusgleichTeam[][] = lgaLigen.map(() => []);
  const letzterIdx = lgaLigen.length - 1;
  for (const t of lgaTeams) {
    const idx = t.leagueId ? ligaIndex.get(t.leagueId) : letzterIdx;
    belegung[idx ?? letzterIdx].push(t);
  }

  // Hilfsfunktion: Ringe zum Vergleich (null -> -1, gilt als schwächste)
  const r = (t: AusgleichTeam) => (typeof t.ringe === 'number' ? t.ringe : -1);

  // Von oben nach unten ausgleichen.
  // Zu wenige in Liga i -> stärkste aus i+1 hochziehen.
  // Zu viele in Liga i -> schwächste nach i+1 schieben.
  for (let i = 0; i < lgaLigen.length; i++) {
    // Zu viele: schwächste nach unten schieben
    while (belegung[i].length > zielGroessen[i] && i + 1 < lgaLigen.length) {
      // schwächstes Team dieser Liga
      belegung[i].sort((a, b) => r(b) - r(a)); // stärkste zuerst
      const weg = belegung[i].pop()!;          // schwächstes
      belegung[i + 1].push(weg);
    }
    // Zu wenige: stärkste aus der Liga darunter hochziehen
    while (belegung[i].length < zielGroessen[i] && i + 1 < lgaLigen.length) {
      belegung[i + 1].sort((a, b) => r(b) - r(a)); // stärkste zuerst
      const rauf = belegung[i + 1].shift();
      if (!rauf) break;
      belegung[i].push(rauf);
    }
  }

  // "I nie tiefer als II" wahren: pro Verein prüfen und ggf. innerhalb der belegten
  // Ligen nach Römerzahl neu zuordnen (gleiche Ligen bleiben gleich -> zusammen erlaubt).
  const finalLigaIndex = new Map<string, number>();
  belegung.forEach((teamsInLiga, idx) => teamsInLiga.forEach((t) => finalLigaIndex.set(t.docId, idx)));
  const proVerein = new Map<string, AusgleichTeam[]>();
  for (const t of lgaTeams) {
    if (staerke(t.name) === 99) continue;
    if (!proVerein.has(t.clubId)) proVerein.set(t.clubId, []);
    proVerein.get(t.clubId)!.push(t);
  }
  for (const vteams of proVerein.values()) {
    if (vteams.length < 2) continue;
    const belegteIdx = vteams.map((t) => finalLigaIndex.get(t.docId)!).sort((a, b) => a - b);
    const nachStaerke = [...vteams].sort((a, b) => staerke(a.name) - staerke(b.name));
    nachStaerke.forEach((t, k) => finalLigaIndex.set(t.docId, belegteIdx[k]));
  }

  // Vorschläge zusammenstellen (nur echte Änderungen).
  const vorschlaege: AusgleichVorschlag[] = [];
  for (const t of lgaTeams) {
    const zielIdx = finalLigaIndex.get(t.docId);
    if (zielIdx === undefined) continue;
    const zielLiga = lgaLigen[zielIdx];
    if (t.leagueId === zielLiga.id) continue; // unverändert
    const vonIdx = ligaIndex.get(t.leagueId!);
    const richtung = vonIdx === undefined ? 'eingeordnet' : (zielIdx < vonIdx! ? 'aufgerückt' : 'abgerückt');
    const grund = t.ringe === null
      ? 'Neue Mannschaft ohne Vorjahr'
      : `${richtung} (Ligagrößen-Ausgleich, ${t.ringe} Ringe)`;
    vorschlaege.push({
      docId: t.docId,
      name: t.name,
      vonLigaId: t.leagueId,
      nachLigaId: zielLiga.id,
      nachLigaName: zielLiga.name,
      grund,
    });
  }
  return vorschlaege;
}
