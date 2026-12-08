"use client";

import { useState, useEffect, useMemo } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { ShooterComparisonSelector, Shooter } from '@/components/statistics/ShooterComparisonSelector';
import { ShooterComparisonChart } from '@/components/statistics/ShooterComparisonChart';
import { NativeSelect } from '@/components/ui/native-select';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ChevronLeft, Users } from 'lucide-react';
import Link from 'next/link';
import { fetchSeasons, fetchLeagues, fetchShooterPerformanceData, type ShooterPerformanceData } from '@/lib/services/statistics-service';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { mitZeitlimit } from '@/lib/utils/retry';
import { durchgangsNummern } from '@/lib/utils/statistik-aufbereitung';

export default function ShooterComparisonPage() {
  // Filter-States
  const [seasons, setSeasons] = useState<Array<{ id: string; name: string; year: number }>>([]);
  const [leagues, setLeagues] = useState<Array<{ id: string; name: string; type: string }>>([]);
  
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedLeague, setSelectedLeague] = useState<string>('all');
  
  // Daten-States
  const [performanceData, setPerformanceData] = useState<ShooterPerformanceData[]>([]);
  const [selectedShooters, setSelectedShooters] = useState<Shooter[]>([]);
  
  // Loading- und Fehler-States
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [filterFehler, setFilterFehler] = useState<string | null>(null);
  const [datenFehler, setDatenFehler] = useState<string | null>(null);
  const [filterVersuch, setFilterVersuch] = useState(0);
  const [datenVersuch, setDatenVersuch] = useState(0);
  
  // Lade Saisons (wiederholbar)
  useEffect(() => {
    let aktuell = true;
    setFilterFehler(null);
    mitZeitlimit(fetchSeasons(), 60000)
      .then(seasonsData => {
        if (!aktuell) return;
        setSeasons(seasonsData);
        if (seasonsData.length > 0) {
          setSelectedSeason(prev => prev || seasonsData[0].id);
        }
      })
      .catch(error => {
        if (!aktuell) return;
        logError('Fehler beim Laden der Saisons:', error);
        setFilterFehler(behandleLadefehler(error));
      });
    return () => { aktuell = false; };
  }, [filterVersuch]);
  
  // Lade Ligen, wenn sich die Saison ändert
  useEffect(() => {
    if (!selectedSeason) return;
    let aktuell = true;
    mitZeitlimit(fetchLeagues(selectedSeason), 60000)
      .then(leaguesData => {
        if (!aktuell) return;
        setLeagues(leaguesData);
        setSelectedLeague('all');
      })
      .catch(error => {
        if (!aktuell) return;
        logError('Fehler beim Laden der Ligen:', error);
        setFilterFehler(behandleLadefehler(error));
      });
    return () => { aktuell = false; };
  }, [selectedSeason, filterVersuch]);
  
  // Lade die Leistungsdaten einmal je Filter; veraltete Antworten werden verworfen
  useEffect(() => {
    if (!selectedSeason) return;
    let aktuell = true;
    setIsLoading(true);
    setDatenFehler(null);
    mitZeitlimit(
      fetchShooterPerformanceData(selectedSeason, selectedLeague !== 'all' ? selectedLeague : undefined),
      90000
    )
      .then(daten => {
        if (!aktuell) return;
        setPerformanceData(daten);
      })
      .catch(error => {
        if (!aktuell) return;
        logError('Fehler beim Laden der Schützendaten:', error);
        setPerformanceData([]);
        setDatenFehler(behandleLadefehler(error));
      })
      .finally(() => { if (aktuell) setIsLoading(false); });
    return () => { aktuell = false; };
  }, [selectedSeason, selectedLeague, datenVersuch]);

  // Auswahlliste: je Schützen-ID ein Eintrag (bei mehreren Disziplinen der mit den meisten Durchgängen)
  const besteMap = useMemo(() => {
    const beste = new Map<string, ShooterPerformanceData>();
    performanceData.forEach(s => {
      const bisher = beste.get(s.shooterId);
      if (!bisher || s.roundsShot > bisher.roundsShot) beste.set(s.shooterId, s);
    });
    return beste;
  }, [performanceData]);

  const allShooters: Shooter[] = useMemo(() => {
    return Array.from(besteMap.values()).map(shooter => ({
      id: shooter.shooterId,
      name: shooter.shooterName,
      teamName: shooter.teamName,
      averageScore: shooter.averageScore
    }));
  }, [besteMap]);

  // Diagrammdaten: aus den bereits geladenen Daten, Durchgänge aus den Schlüsseln dgN abgeleitet
  const chartData = useMemo(() => {
    const ausgewaehlt = selectedShooters
      .map(s => besteMap.get(s.id))
      .filter((s): s is ShooterPerformanceData => !!s);
    if (ausgewaehlt.length === 0) return [];
    return durchgangsNummern(ausgewaehlt).map(dg => {
      const dataPoint: { name: string; [key: string]: any } = { name: `DG ${dg}` };
      ausgewaehlt.forEach(shooter => {
        const wert = shooter.results[`dg${dg}`];
        dataPoint[shooter.shooterId] = typeof wert === 'number' ? wert : null;
      });
      return dataPoint;
    });
  }, [selectedShooters, besteMap]);
  
  // Funktion zum Exportieren des Diagramms als PNG
  const exportChart = () => {
    const chartElement = document.getElementById('shooter-comparison-chart');
    if (!chartElement) return;
    
    try {
      // SVG in Canvas umwandeln und als PNG herunterladen
      const svgElement = chartElement.querySelector('svg');
      if (!svgElement) return;
      
      const svgData = new XMLSerializer().serializeToString(svgElement);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      const img = new Image();
      img.onload = () => {
        canvas.width = img.width;
        canvas.height = img.height;
        ctx?.drawImage(img, 0, 0);
        
        const pngFile = canvas.toDataURL('image/png');
        const downloadLink = document.createElement('a');
        downloadLink.download = 'Schützenvergleich.png';
        downloadLink.href = pngFile;
        downloadLink.click();
      };
      
      img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
    } catch (error) {
      logError('Fehler beim Exportieren des Diagramms:', error);
      alert('Das Diagramm konnte nicht exportiert werden.');
    }
  };

  return (
    <div className="container py-8 max-w-7xl mx-auto">
      <div className="relative mb-6 overflow-hidden rounded-2xl border bg-gradient-to-br from-emerald-500/10 via-background to-background p-6 animate-fade-in">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 p-2.5 text-white shadow-lg">
              <Users className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 bg-clip-text text-transparent">
                Schützenvergleich
              </h1>
              <p className="text-sm text-muted-foreground">Bis zu 6 Schützen über die Durchgänge gegenüberstellen</p>
            </div>
          </div>
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <Link href="/statistik" className="flex items-center justify-center">
              <ChevronLeft className="mr-2 h-4 w-4" />
              Übersicht
            </Link>
          </Button>
        </div>
      </div>
      
      <div className="glass-card space-y-4 rounded-xl border-0 p-4 shadow-sm mb-6">
        <div>
          <Label htmlFor="season-select" className="text-base font-medium">Saison</Label>
          <NativeSelect
            value={selectedSeason}
            onValueChange={setSelectedSeason}
            disabled={seasons.length === 0}
            placeholder="Saison auswählen"
            options={seasons.map(season => ({ value: season.id, label: season.name }))}
            className="h-12 text-base mt-1"
          />
        </div>
        
        <div>
          <Label htmlFor="league-select" className="text-base font-medium">Liga</Label>
          <NativeSelect
            value={selectedLeague}
            onValueChange={setSelectedLeague}
            disabled={leagues.length === 0}
            placeholder="Alle Ligen"
            options={[
              { value: 'all', label: 'Alle Ligen' },
              ...leagues.map(league => ({ value: league.id, label: league.name }))
            ]}
            className="h-12 text-base mt-1"
          />
        </div>
      </div>
      
      {!filterFehler && seasons.length === 0 && (
        <p className="mb-4 rounded-md bg-muted p-3 text-sm text-muted-foreground">
          Es sind noch keine laufenden oder abgeschlossenen Saisons vorhanden.
        </p>
      )}
      {filterFehler && (
        <div className="mb-4">
          <FehlerKarte titel="Saisons oder Ligen konnten nicht geladen werden" meldung={filterFehler} onRetry={() => setFilterVersuch(v => v + 1)} />
        </div>
      )}
      {datenFehler && (
        <div className="mb-4">
          <FehlerKarte titel="Schützendaten konnten nicht geladen werden" meldung={datenFehler} onRetry={() => setDatenVersuch(v => v + 1)} />
        </div>
      )}

      <ShooterComparisonSelector 
        shooters={allShooters}
        maxSelections={6}
        onSelectionChange={setSelectedShooters}
      />
      
      <ShooterComparisonChart 
        data={chartData}
        selectedShooters={selectedShooters}
        isLoading={isLoading}
        onExport={exportChart}
      />
    </div>
  );
}
