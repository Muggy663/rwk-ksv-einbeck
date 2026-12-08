import { describe, it, expect } from 'vitest';
import { planNewSeason, seasonDocId } from './season-plan';

const ligen = [
  { id: 'l1', data: { name: 'Kreisoberliga', order: 1 } },
  { id: 'l2', data: { name: 'Kreisliga', order: 2 } },
];
const teams = [
  { id: 't1', data: { name: 'A I', clubId: 'cA', leagueId: 'l1' } },
  { id: 't2', data: { name: 'B I', clubId: 'cB', leagueId: 'l2' } },
];

describe('planNewSeason', () => {
  it('vergibt feste, wiederholbare IDs', () => {
    const base = { sourceSeasonId: 's', targetYear: 2027, targetType: 'KK' as const, newClubs: [], sourceLeagues: ligen, sourceTeams: teams };
    const p1 = planNewSeason(base);
    const p2 = planNewSeason(base);
    expect(p1.seasonId).toBe(seasonDocId(2027, 'KK'));
    expect(p1.childDocs.map(d => d.id)).toEqual(p2.childDocs.map(d => d.id));
    expect(p1.childDocs.map(d => d.id)).toContain('season_2027_KK_team_t1');
  });

  it('setzt Rückverweise und Vorjahres-Rang', () => {
    const p = planNewSeason({ sourceSeasonId: 's', targetYear: 2027, targetType: 'KK', newClubs: [], sourceLeagues: ligen, sourceTeams: teams });
    const t2 = p.childDocs.find(d => d.id === 'season_2027_KK_team_t2')!;
    expect(t2.data.sourceTeamId).toBe('t2');
    expect(t2.data.previousOrder).toBe(2);
    expect(t2.data.leagueId).toBe('season_2027_KK_league_l2');
  });

  it('neue Vereine starten in der niedrigsten Liga, komplett neue bekommen ein Team', () => {
    const p = planNewSeason({
      sourceSeasonId: 's', targetYear: 2027, targetType: 'KK', newClubs: ['cA', 'cNeu'],
      sourceLeagues: ligen, sourceTeams: teams, clubNames: { cNeu: 'Neu' },
    });
    expect(p.childDocs.find(d => d.id === 'season_2027_KK_team_t1')!.data.leagueId).toBe('season_2027_KK_league_l2');
    const neu = p.childDocs.find(d => d.id === 'season_2027_KK_newclub_cNeu')!;
    expect(neu.data.name).toBe('Neu I');
  });

  it('bricht bei leerer Quelle ab', () => {
    expect(() => planNewSeason({ sourceSeasonId: 's', targetYear: 2027, targetType: 'KK', newClubs: [], sourceLeagues: [], sourceTeams: teams })).toThrow(/keine Ligen/);
    expect(() => planNewSeason({ sourceSeasonId: 's', targetYear: 2027, targetType: 'KK', newClubs: [], sourceLeagues: ligen, sourceTeams: [] })).toThrow(/keine Mannschaften/);
  });
});
