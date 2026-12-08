// Intelligente Statistik-Analyse mit Gemini AI
import { db } from '@/lib/firebase/config';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { collection, query, where } from 'firebase/firestore';
import { ladeSaisonJahr, ermittleCollections, istRinge } from '@/lib/services/statistics-service';
import { teamTrend, ausgeglichenheit, prognoseBelastbar, type TeamTrend } from '@/lib/utils/insight-analyse';

export interface StatisticsInsight {
  type: 'prognose' | 'trend' | 'performance' | 'anomaly';
  title: string;
  message: string;
  confidence: 'high' | 'medium' | 'low';
  data?: any;
}

export interface TeamPerformanceData {
  teamId: string;
  teamName: string;
  currentPoints: number;
  averagePerRound: number;
  /** 'unknown' = weniger als 3 Durchgänge, keine Trendaussage möglich */
  trend: TeamTrend;
  roundsPlayed: number;
  position: number;
  totalTeams: number;
}

export interface LeagueAnalysisData {
  leagueId: string;
  leagueName: string;
  teams: TeamPerformanceData[];
  competitiveness: number | null; // 0-1, wie ausgeglichen die Liga ist; null bei zu wenig Daten
  averageScore: number;
  roundsCompleted: number;
}

class IntelligentStatisticsService {
  
  /**
   * Erzeugt Auswertungen für die gewählte Saison. Wirft bei Ladefehlern (die Oberfläche zeigt dann
   * "Erneut versuchen"). Leere Liste = zu wenig Daten für belastbare Aussagen.
   */
  async generateInsights(
    seasonId: string,
    leagueId?: string,
    _clubId?: string
  ): Promise<StatisticsInsight[]> {
    const insights: StatisticsInsight[] = [];
    const liga = leagueId && leagueId !== 'all' ? leagueId : undefined;

    // Jahr der GEWÄHLTEN Saison und deren Disziplin-Collections
    const competitionYear = await ladeSaisonJahr(seasonId);
    const collections = await ermittleCollections(competitionYear, liga);
    const scores = await this.ladeScores(competitionYear, collections, liga);

    // Mannschafts-Auswertungen nur für eine einzelne Liga (Platzierungen über mehrere Ligen sind sinnlos)
    if (liga) {
      const leagueData = await this.getLeagueAnalysisData(seasonId, liga, scores);
      if (leagueData) {
        insights.push(...this.generatePrognoseInsights(leagueData));
        insights.push(...this.generateTrendInsights(leagueData));
        insights.push(...this.generatePerformanceInsights(leagueData));
      }
    }

    insights.push(...this.generateRoundInsights(scores));
    return insights;
  }

  /** Lädt alle Ergebnisse der Saison je Disziplin-Collection in einer Abfrage. */
  private async ladeScores(competitionYear: number, collections: string[], leagueId?: string): Promise<any[]> {
    const snapshots = await Promise.all(collections.map(name => {
      const constraints = [where('competitionYear', '==', competitionYear)];
      if (leagueId) constraints.push(where('leagueId', '==', leagueId));
      return getDocsRobust(query(collection(db, name), ...constraints));
    }));
    return snapshots.flatMap(snap => snap.docs.map(d => d.data()));
  }

  private async getLeagueAnalysisData(seasonId: string, leagueId: string, scores: any[]): Promise<LeagueAnalysisData | null> {
    const teamsSnapshot = await getDocsRobust(
      query(collection(db, 'rwk_teams'), where('seasonId', '==', seasonId), where('leagueId', '==', leagueId))
    );
    if (teamsSnapshot.empty) return null;

    // Durchgangssummen je Mannschaft aus den bereits geladenen Ergebnissen
    const proTeam = new Map<string, Map<number, number>>();
    scores.forEach(score => {
      const round = Number(score.durchgang);
      if (!score.teamId || !Number.isFinite(round) || !istRinge(score.totalRinge)) return;
      const runden = proTeam.get(score.teamId) ?? new Map<number, number>();
      runden.set(round, (runden.get(round) ?? 0) + score.totalRinge);
      proTeam.set(score.teamId, runden);
    });

    const teams: TeamPerformanceData[] = teamsSnapshot.docs.map(teamDoc => {
      const runden = proTeam.get(teamDoc.id) ?? new Map<number, number>();
      const reihenfolge = Array.from(runden.entries()).sort((a, b) => a[0] - b[0]).map(([, summe]) => summe);
      const currentPoints = reihenfolge.reduce((sum, v) => sum + v, 0);
      return {
        teamId: teamDoc.id,
        teamName: teamDoc.data().name,
        currentPoints,
        averagePerRound: reihenfolge.length > 0 ? currentPoints / reihenfolge.length : 0,
        trend: teamTrend(reihenfolge),
        roundsPlayed: reihenfolge.length,
        position: 0, // Wird später gesetzt
        totalTeams: 0 // Wird später gesetzt
      };
    });

    teams.sort((a, b) => b.currentPoints - a.currentPoints);
    teams.forEach((team, index) => {
      team.position = index + 1;
      team.totalTeams = teams.length;
    });

    const ausgeglichen = ausgeglichenheit(teams.map(t => t.currentPoints));
    return {
      leagueId,
      leagueName: 'Die Liga',
      teams,
      competitiveness: ausgeglichen ? ausgeglichen.wert : null,
      averageScore: ausgeglichen ? ausgeglichen.mittelwert : 0,
      roundsCompleted: teams.reduce((max, t) => Math.max(max, t.roundsPlayed), 0)
    };
  }
  
  private generatePrognoseInsights(leagueData: LeagueAnalysisData): StatisticsInsight[] {
    const insights: StatisticsInsight[] = [];
    
    // Aufstiegs-/Abstiegsaussagen nur bei belastbarer Datenlage (genug Teams, alle mit mindestens 3 Durchgängen)
    if (!prognoseBelastbar(leagueData.teams)) return insights;
    const topTeams = leagueData.teams.slice(0, 2);
    const bottomTeams = leagueData.teams.slice(-2);
    
    topTeams.forEach(team => {
      if (team.trend === 'up' && team.roundsPlayed >= 3) {
        insights.push({
          type: 'prognose',
          title: '📈 Aufstiegskandidat',
          message: `Basierend auf der aktuellen Form steigt ${team.teamName} wahrscheinlich auf. Starker Trend mit ${team.averagePerRound.toFixed(0)} Ringen pro Durchgang.`,
          confidence: 'high'
        });
      }
    });
    
    bottomTeams.forEach(team => {
      if (team.trend === 'down' && team.position > leagueData.teams.length * 0.8) {
        insights.push({
          type: 'prognose',
          title: '📉 Abstiegsgefahr',
          message: `${team.teamName} ist abstiegsgefährdet. Negativer Trend auf Platz ${team.position} von ${team.totalTeams}.`,
          confidence: 'medium'
        });
      }
    });
    
    return insights;
  }
  
  private generateTrendInsights(leagueData: LeagueAnalysisData): StatisticsInsight[] {
    const insights: StatisticsInsight[] = [];
    
    // Liga-Ausgeglichenheit (nur mit mindestens 3 Durchgängen und gültigem Wert)
    const competitiveness = leagueData.roundsCompleted >= 3 ? leagueData.competitiveness : null;
    if (competitiveness === null) {
      // keine Aussage
    } else if (competitiveness > 0.8) {
      insights.push({
        type: 'trend',
        title: '⚖️ Ausgeglichene Liga',
        message: `${leagueData.leagueName} ist dieses Jahr besonders ausgeglichen. Nur ${Math.round((1 - competitiveness) * 100)}% Leistungsunterschied zwischen den Teams.`,
        confidence: 'high'
      });
    } else if (competitiveness < 0.4) {
      insights.push({
        type: 'trend',
        title: '📊 Dominante Teams',
        message: `Klare Hierarchie in ${leagueData.leagueName}. Große Leistungsunterschiede zwischen Spitze und Tabellenmitte.`,
        confidence: 'high'
      });
    }
    
    // Trend-Teams identifizieren
    const upwardTeams = leagueData.teams.filter(t => t.trend === 'up').length;
    
    if (prognoseBelastbar(leagueData.teams) && upwardTeams > leagueData.teams.length * 0.6) {
      insights.push({
        type: 'trend',
        title: '🚀 Leistungssteigerung',
        message: `${upwardTeams} von ${leagueData.teams.length} Teams zeigen einen positiven Trend. Allgemeine Leistungssteigerung in der Liga.`,
        confidence: 'medium'
      });
    }
    
    return insights;
  }
  
  private generatePerformanceInsights(leagueData: LeagueAnalysisData): StatisticsInsight[] {
    const insights: StatisticsInsight[] = [];
    
    // Durchschnitts-Analyse
    // Vergleich je Durchgang: Ø Ringe pro Durchgang eines Teams gegen den Ø aller Teams mit Ergebnissen
    const mitErgebnis = leagueData.teams.filter(t => t.roundsPlayed >= 3);
    if (mitErgebnis.length < 2) return insights;
    const ligaSchnitt = mitErgebnis.reduce((s, t) => s + t.averagePerRound, 0) / mitErgebnis.length;
    if (!(ligaSchnitt > 0)) return insights;
    const highPerformers = mitErgebnis.filter(t => t.averagePerRound > ligaSchnitt * 1.1);
    
    if (highPerformers.length > 0) {
      const bestTeam = highPerformers[0];
      insights.push({
        type: 'performance',
        title: '🏆 Spitzenleistung',
        message: `${bestTeam.teamName} dominiert mit ${bestTeam.averagePerRound.toFixed(0)} Ringen pro Durchgang (${((bestTeam.averagePerRound / ligaSchnitt - 1) * 100).toFixed(1)}% über Ligaschnitt).`,
        confidence: 'high'
      });
    }
    
    return insights;
  }
  
  private generateRoundInsights(scoresAlle: any[]): StatisticsInsight[] {
    const insights: StatisticsInsight[] = [];

    // Gruppiere nach Durchgängen (nur gültige Werte; 0 Ringe zählt)
    const roundAverages = new Map<number, number[]>();
    scoresAlle.forEach(score => {
      const round = Number(score.durchgang);
      if (!Number.isFinite(round) || !istRinge(score.totalRinge)) return;
      if (!roundAverages.has(round)) roundAverages.set(round, []);
      roundAverages.get(round)!.push(score.totalRinge);
    });

    // Durchschnitt pro Durchgang; mindestens 10 Ergebnisse je Durchgang
    const roundStats = Array.from(roundAverages.entries()).map(([round, ringzahlen]) => ({
      round,
      average: ringzahlen.reduce((sum, r) => sum + r, 0) / ringzahlen.length,
      count: ringzahlen.length
    })).filter(stat => stat.count >= 10);

    if (roundStats.length >= 3) {
      const weakestRound = roundStats.reduce((min, current) => current.average < min.average ? current : min);
      const strongestRound = roundStats.reduce((max, current) => current.average > max.average ? current : max);

      if (weakestRound.round !== strongestRound.round) {
        insights.push({
          type: 'performance',
          title: '🎯 Durchgangs-Analyse',
          message: `In dieser Saison war Durchgang ${weakestRound.round} bisher der schwächste (${weakestRound.average.toFixed(1)} Ringe Ø), Durchgang ${strongestRound.round} der stärkste (${strongestRound.average.toFixed(1)} Ringe Ø).`,
          confidence: 'medium'
        });
      }
    }

    return insights;
  }
}

export const intelligentStatisticsService = new IntelligentStatisticsService();
