"use client";

import { useState, useEffect } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { fetchTopShootersWithTrendDetail } from '@/lib/services/enhanced-statistics-service';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { mitZeitlimit } from '@/lib/utils/retry';
import { TrendAnalysisCard } from '@/components/statistics/advanced/TrendAnalysisCard';
import { Skeleton } from '@/components/ui/skeleton';

interface TrendAnalysisProps {
  seasonId?: string;
  leagueId?: string;
  clubId?: string;
}

export function TrendAnalysis({ seasonId, leagueId, clubId }: TrendAnalysisProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [shooters, setShooters] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [ausgeblendet, setAusgeblendet] = useState(0);
  const [versuch, setVersuch] = useState(0);

  // Lade Schützentrends, wenn sich die Props ändern. Veraltete Antworten werden verworfen.
  useEffect(() => {
    if (!seasonId) return;
    let aktuell = true;
    setIsLoading(true);
    setError(null);
    mitZeitlimit(
      fetchTopShootersWithTrendDetail(
        seasonId,
        leagueId !== 'all' ? leagueId : undefined,
        clubId !== 'all' ? clubId : undefined,
        30 // Maximal 30 Schützen
      ),
      90000
    )
      .then(ergebnis => {
        if (!aktuell) return;
        setShooters(ergebnis.schuetzen);
        setAusgeblendet(ergebnis.ausgeblendet);
      })
      .catch(err => {
        if (!aktuell) return;
        logError('Fehler beim Laden der Schützentrends:', err);
        setError(behandleLadefehler(err));
      })
      .finally(() => { if (aktuell) setIsLoading(false); });
    return () => { aktuell = false; };
  }, [seasonId, leagueId, clubId, versuch]);

  if (isLoading) {
    return <Skeleton className="h-[500px] w-full" />;
  }

  if (error) {
    return <FehlerKarte meldung={error} onRetry={() => setVersuch(v => v + 1)} />;
  }

  return (
    <div className="space-y-3">
      <TrendAnalysisCard shooters={shooters} />
      {ausgeblendet > 0 && (
        <p className="text-xs text-muted-foreground">
          {ausgeblendet} {ausgeblendet === 1 ? 'Schütze wird' : 'Schützen werden'} nicht angezeigt: Für eine Trendaussage braucht es mindestens 3 Durchgänge.
        </p>
      )}
    </div>
  );
}