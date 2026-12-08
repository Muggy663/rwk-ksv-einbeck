import { fetchShooterPerformanceData } from '@/lib/services/statistics-service';
import { schuetzenTrend } from '@/lib/utils/insight-analyse';

/**
 * Lädt Top-Schützen mit Trendanalyse
 * @param seasonId - ID der Saison
 * @param leagueId - ID der Liga (optional)
 * @param clubId - ID des Vereins (optional)
 * @param limit - Maximale Anzahl der Schützen (optional)
 * @returns Array von Schützen mit Trendanalyse
 */
export interface SchuetzeMitTrend {
  shooterId: string;
  shooterName: string;
  teamName: string;
  averageScore: number;
  trend: 'rising' | 'stable' | 'falling';
  trendValue: number;
}

export interface TopSchuetzenErgebnis {
  schuetzen: SchuetzeMitTrend[];
  /** Schützen mit weniger als MIN_DURCHGAENGE Durchgängen: nicht in der Rangliste, kein Trend */
  ausgeblendet: number;
}

/**
 * Wie fetchTopShootersWithTrend, liefert zusätzlich die Zahl der ausgeblendeten Schützen mit zu wenigen Durchgängen.
 * Wirft bei Ladefehlern.
 */
export async function fetchTopShootersWithTrendDetail(
  seasonId: string,
  leagueId?: string,
  clubId?: string,
  limit: number = 20
): Promise<TopSchuetzenErgebnis> {
  const shooterPerformanceData = await fetchShooterPerformanceData(seasonId, leagueId, clubId);

  const schuetzen: SchuetzeMitTrend[] = [];
  let ausgeblendet = 0;
  for (const shooter of shooterPerformanceData) {
    // Durchgänge in Reihenfolge der Nummern (nicht auf 5 begrenzt); 0 Ringe zählt als Ergebnis
    const scores = Object.keys(shooter.results)
      .map(key => /^dg(\d+)$/.exec(key))
      .filter((m): m is RegExpExecArray => !!m)
      .sort((a, b) => Number(a[1]) - Number(b[1]))
      .map(m => shooter.results[m[0]])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const trend = schuetzenTrend(scores);
    if (!trend) {
      ausgeblendet++;
      continue;
    }
    schuetzen.push({
      shooterId: shooter.shooterId,
      shooterName: shooter.shooterName,
      teamName: shooter.teamName,
      averageScore: shooter.averageScore,
      trend: trend.trend,
      trendValue: trend.wert
    });
  }

  schuetzen.sort((a, b) => b.averageScore - a.averageScore);
  return { schuetzen: schuetzen.slice(0, limit), ausgeblendet };
}

export async function fetchTopShootersWithTrend(
  seasonId: string,
  leagueId?: string,
  clubId?: string,
  limit: number = 20
) {
  return (await fetchTopShootersWithTrendDetail(seasonId, leagueId, clubId, limit)).schuetzen;
}
