// Reine Planung für createNewSeason: bestimmt alle zu schreibenden Dokumente mit FESTEN IDs.
// Feste IDs machen das Anlegen idempotent: ein zweiter Lauf überschreibt dieselben Dokumente
// statt Duplikate zu erzeugen.

export type SeasonTypeKey = 'KK' | 'LD';

export interface PlanDoc {
  collection: 'seasons' | 'rwk_leagues' | 'rwk_teams';
  id: string;
  data: Record<string, any>;
}

export function seasonDocId(year: number, type: SeasonTypeKey): string {
  return `season_${year}_${type}`;
}

export interface SeasonPlanInput {
  sourceSeasonId: string;
  targetYear: number;
  targetType: SeasonTypeKey;
  newClubs: string[];
  sourceLeagues: { id: string; data: Record<string, any> }[];
  sourceTeams: { id: string; data: Record<string, any> }[];
  /** Vereinsnamen für komplett neue Vereine (clubId -> Name) */
  clubNames?: Record<string, string>;
}

export interface SeasonPlan {
  seasonId: string;
  /** Liga- und Team-Dokumente (zuerst schreiben) */
  childDocs: PlanDoc[];
  /** Saison-Dokument (zuletzt schreiben, damit eine Wiederholung nach Teilfehler möglich bleibt) */
  seasonDoc: PlanDoc;
}

export function planNewSeason(input: SeasonPlanInput): SeasonPlan {
  const { targetYear, targetType, newClubs, sourceLeagues, sourceTeams } = input;
  if (sourceLeagues.length === 0) throw new Error('Die Quell-Saison enthält keine Ligen. Es wird nichts angelegt.');
  if (sourceTeams.length === 0) throw new Error('Die Quell-Saison enthält keine Mannschaften. Es wird nichts angelegt.');

  const seasonId = seasonDocId(targetYear, targetType);
  const seasonName = `RWK ${targetYear} ${targetType === 'KK' ? 'Kleinkaliber' : 'Luftdruck'}`;
  const childDocs: PlanDoc[] = [];

  const leagueMapping = new Map<string, string>();
  const leagueOrderMap = new Map<string, number>();
  for (const l of sourceLeagues) {
    const newId = `${seasonId}_league_${l.id}`;
    leagueMapping.set(l.id, newId);
    leagueOrderMap.set(l.id, l.data.order ?? 0);
    childDocs.push({
      collection: 'rwk_leagues',
      id: newId,
      data: { ...l.data, seasonId, competitionYear: targetYear },
    });
  }

  // Niedrigste Liga = höchste order (RWK-Ordnung §7: neue Vereine starten dort)
  const lowest = [...sourceLeagues].sort((a, b) => (b.data.order || 0) - (a.data.order || 0))[0];
  const lowestLeagueNewId = leagueMapping.get(lowest.id);

  for (const t of sourceTeams) {
    let newLeagueId = leagueMapping.get(t.data.leagueId);
    const istNeuerVerein = newClubs.includes(t.data.clubId);
    if (istNeuerVerein && lowestLeagueNewId) newLeagueId = lowestLeagueNewId;
    if (!newLeagueId) continue;
    childDocs.push({
      collection: 'rwk_teams',
      id: `${seasonId}_team_${t.id}`,
      data: {
        ...t.data,
        seasonId,
        leagueId: newLeagueId,
        competitionYear: targetYear,
        isNewClub: istNeuerVerein,
        sourceTeamId: t.id,
        previousOrder: leagueOrderMap.get(t.data.leagueId) ?? null,
      },
    });
  }

  for (const clubId of newClubs) {
    const hatTeam = sourceTeams.some(t => t.data.clubId === clubId);
    if (hatTeam || !lowestLeagueNewId) continue;
    const clubName = input.clubNames?.[clubId] || 'Neuer Verein';
    childDocs.push({
      collection: 'rwk_teams',
      id: `${seasonId}_newclub_${clubId}`,
      data: {
        name: `${clubName} I`,
        clubId,
        clubName,
        seasonId,
        leagueId: lowestLeagueNewId,
        competitionYear: targetYear,
        shooterIds: [],
        isNewClub: true,
      },
    });
  }

  return {
    seasonId,
    childDocs,
    seasonDoc: {
      collection: 'seasons',
      id: seasonId,
      data: { competitionYear: targetYear, type: targetType, status: 'Vorbereitung', name: seasonName },
    },
  };
}
