"use client";

import { useState, useEffect } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NativeSelect } from '@/components/ui/native-select';
import { Label } from '@/components/ui/label';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import { Download, ChevronLeft, BarChart3 } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  fetchSeasons, 
  fetchLeagues, 
  fetchClubs, 
  fetchShooterPerformanceData, 
  fetchTeamComparisonDataMitWarnungen, 
  fetchGenderDistributionData
} from '@/lib/services/statistics-service';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { mitZeitlimit } from '@/lib/utils/retry';
import { durchgangsNummern, liniendiagrammDaten, teamKennzahlen, type TeamKennzahlen } from '@/lib/utils/statistik-aufbereitung';
{/* CrossSeasonStats-Import entfernt */}
import { TrendAnalysis } from '@/components/statistics/TrendAnalysis';
import { IntelligentInsights } from '@/components/ui/intelligent-insights';
import { useSwipe } from '@/hooks/use-swipe';

// Kräftige, gut unterscheidbare Palette – Startfarbe = App-Grün (Primärfarbe)
const COLORS = ['#16a34a', '#2563eb', '#f59e0b', '#dc2626', '#8b5cf6', '#0891b2', '#db2777', '#ea580c'];

export default function StatistikDashboardPage() {
  // Filter-States
  const [seasons, setSeasons] = useState<any[]>([]);
  const [leagues, setLeagues] = useState<any[]>([]);
  const [clubs, setClubs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<string>('performance');
  
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedLeague, setSelectedLeague] = useState<string>('all');
  const [selectedClub, setSelectedClub] = useState<string>('all');
  
  // Daten-States
  const [shooterData, setShooterData] = useState<any[]>([]);
  const [shooterReihen, setShooterReihen] = useState<{ key: string; name: string }[]>([]);
  const [teamData, setTeamData] = useState<any[]>([]);
  const [teamKpi, setTeamKpi] = useState<TeamKennzahlen>({ anzahlGewertet: 0, durchschnitt: null, besteMannschaft: null });
  const [teamWarnungen, setTeamWarnungen] = useState<string[]>([]);
  const [genderData, setGenderData] = useState<any[]>([]);
  
  // Loading- und Fehler-States
  const [isLoadingShooterData, setIsLoadingShooterData] = useState<boolean>(false);
  const [isLoadingTeamData, setIsLoadingTeamData] = useState<boolean>(false);
  const [isLoadingGenderData, setIsLoadingGenderData] = useState<boolean>(false);
  const [shooterFehler, setShooterFehler] = useState<string | null>(null);
  const [teamFehler, setTeamFehler] = useState<string | null>(null);
  const [genderFehler, setGenderFehler] = useState<string | null>(null);
  const [filterFehler, setFilterFehler] = useState<string | null>(null);
  const [filterVersuch, setFilterVersuch] = useState(0);
  const [datenVersuch, setDatenVersuch] = useState(0);
  
  // Lade Saisons und Vereine (wiederholbar über filterVersuch)
  useEffect(() => {
    let aktuell = true;
    setFilterFehler(null);
    Promise.all([mitZeitlimit(fetchSeasons(), 60000), mitZeitlimit(fetchClubs(), 60000)])
      .then(([seasonsData, clubsData]) => {
        if (!aktuell) return;
        setSeasons(seasonsData);
        setClubs(clubsData);
        if (seasonsData.length > 0) {
          setSelectedSeason(prev => prev || seasonsData[0].id);
        }
      })
      .catch(error => {
        if (!aktuell) return;
        logError("Fehler beim Laden der Saisons/Vereine:", error);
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
        logError("Fehler beim Laden der Ligen:", error);
        setFilterFehler(behandleLadefehler(error));
      });
    return () => { aktuell = false; };
  }, [selectedSeason, filterVersuch]);
  
  // Lade Daten, wenn sich die Filter ändern. Veraltete Antworten werden verworfen (aktuell = false).
  useEffect(() => {
    if (!selectedSeason) return;
    let aktuell = true;
    const liga = selectedLeague !== 'all' ? selectedLeague : undefined;
    const verein = selectedClub !== 'all' ? selectedClub : undefined;
    const GESAMT_ZEITLIMIT = 90000;

    setIsLoadingShooterData(true);
    setShooterFehler(null);
    mitZeitlimit(fetchShooterPerformanceData(selectedSeason, liga, verein), GESAMT_ZEITLIMIT)
      .then(shooterPerformanceData => {
        if (!aktuell) return;
        // Nur die Top 6 Schützen (mit mindestens einem Ergebnis) für das Diagramm
        const topShooters = [...shooterPerformanceData]
          .filter(s => s.roundsShot > 0)
          .sort((a, b) => b.averageScore - a.averageScore)
          .slice(0, 6);
        const { punkte, reihen } = liniendiagrammDaten(topShooters, durchgangsNummern(topShooters));
        setShooterData(punkte);
        setShooterReihen(reihen);
      })
      .catch(error => {
        if (!aktuell) return;
        logError("Fehler beim Laden der Schützenleistungsdaten:", error);
        setShooterFehler(behandleLadefehler(error));
      })
      .finally(() => { if (aktuell) setIsLoadingShooterData(false); });

    setIsLoadingTeamData(true);
    setTeamFehler(null);
    mitZeitlimit(fetchTeamComparisonDataMitWarnungen(selectedSeason, liga), GESAMT_ZEITLIMIT)
      .then(({ teams, warnungen }) => {
        if (!aktuell) return;
        // Kennzahlen aus der ungekürzten Liste, nur das Diagramm wird auf 8 Teams gekürzt
        setTeamKpi(teamKennzahlen(teams));
        setTeamWarnungen(warnungen);
        setTeamData(
          teams
            .filter(team => team.roundsShot > 0)
            .sort((a, b) => b.averageScore - a.averageScore)
            .slice(0, 8)
            .map(team => ({
              name: team.teamName,
              durchschnitt: parseFloat(team.averageScore.toFixed(1))
            }))
        );
      })
      .catch(error => {
        if (!aktuell) return;
        logError("Fehler beim Laden der Mannschaftsvergleichsdaten:", error);
        setTeamFehler(behandleLadefehler(error));
      })
      .finally(() => { if (aktuell) setIsLoadingTeamData(false); });

    setIsLoadingGenderData(true);
    setGenderFehler(null);
    mitZeitlimit(fetchGenderDistributionData(selectedSeason, liga, verein), GESAMT_ZEITLIMIT)
      .then(verteilung => {
        if (!aktuell) return;
        const daten = [
          { name: 'Männlich', value: verteilung.male },
          { name: 'Weiblich', value: verteilung.female }
        ];
        if (verteilung.unbekannt > 0) daten.push({ name: 'Unbekannt', value: verteilung.unbekannt });
        setGenderData(daten);
      })
      .catch(error => {
        if (!aktuell) return;
        logError("Fehler beim Laden der Geschlechterverteilungsdaten:", error);
        setGenderFehler(behandleLadefehler(error));
      })
      .finally(() => { if (aktuell) setIsLoadingGenderData(false); });

    return () => { aktuell = false; };
  }, [selectedSeason, selectedLeague, selectedClub, datenVersuch]);
  
  // Funktion zum Exportieren eines Diagramms als PNG
  const tabs = ['performance', 'comparison', 'distribution', 'trend-analysis'];
  
  const swipeRef = useSwipe({
    onSwipeLeft: () => {
      const currentIndex = tabs.indexOf(activeTab);
      if (currentIndex < tabs.length - 1) {
        setActiveTab(tabs[currentIndex + 1]);
      }
    },
    onSwipeRight: () => {
      const currentIndex = tabs.indexOf(activeTab);
      if (currentIndex > 0) {
        setActiveTab(tabs[currentIndex - 1]);
      }
    }
  });

  const exportChart = (chartId: string, filename: string) => {
    const chartElement = document.getElementById(chartId);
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
        downloadLink.download = filename;
        downloadLink.href = pngFile;
        downloadLink.click();
      };
      
      img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
    } catch (error) {
      logError('Fehler beim Exportieren des Diagramms:', error);
      alert('Das Diagramm konnte nicht exportiert werden.');
    }
  };

  // KPI-Kennzahlen: aus den vollständigen Daten, bei Ladefehler oder fehlenden Daten "–"
  const teamAverage =
    !teamFehler && teamKpi.durchschnitt !== null ? teamKpi.durchschnitt.toFixed(1) : '–';
  const bestTeam = !teamFehler && teamKpi.besteMannschaft ? teamKpi.besteMannschaft : '–';
  const shooterCount = genderFehler ? 0 : genderData.reduce((s, g) => s + (g.value || 0), 0);

  return (
    <div className="container py-8 max-w-7xl mx-auto">
      {/* Hero */}
      <div className="relative mb-6 overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/10 via-background to-background p-6 animate-fade-in">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-primary to-emerald-600 p-2.5 text-white shadow-lg">
              <BarChart3 className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-primary via-emerald-600 to-primary bg-clip-text text-transparent">
                Statistik-Dashboard
              </h1>
              <p className="text-sm text-muted-foreground">Leistung, Teams und Verteilung der ausgewählten Saison</p>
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

      {/* KPI-Kacheln */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass-card rounded-xl border-0 p-4 shadow-sm">
          <p className="text-xs text-muted-foreground">Ø Mannschaft je Durchgang</p>
          <p className="mt-1 text-2xl font-bold text-primary">{teamAverage}</p>
        </div>
        <div className="glass-card rounded-xl border-0 p-4 shadow-sm">
          <p className="text-xs text-muted-foreground">Bestes Team</p>
          <p className="mt-1 truncate text-lg font-semibold" title={bestTeam}>{bestTeam}</p>
        </div>
        <div className="glass-card rounded-xl border-0 p-4 shadow-sm">
          <p className="text-xs text-muted-foreground">Schützen</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{shooterCount || '–'}</p>
        </div>
        <div className="glass-card rounded-xl border-0 p-4 shadow-sm">
          <p className="text-xs text-muted-foreground">Teams gewertet</p>
          <p className="mt-1 text-2xl font-bold text-blue-600">{!teamFehler && teamKpi.anzahlGewertet > 0 ? teamKpi.anzahlGewertet : '–'}</p>
        </div>
      </div>

      {!filterFehler && seasons.length === 0 && (
        <p className="mb-4 rounded-md bg-muted p-3 text-sm text-muted-foreground">
          Es sind noch keine laufenden oder abgeschlossenen Saisons vorhanden.
        </p>
      )}
      {filterFehler && (
        <div className="mb-4">
          <FehlerKarte titel="Saisons, Ligen oder Vereine konnten nicht geladen werden" meldung={filterFehler} onRetry={() => setFilterVersuch(v => v + 1)} />
        </div>
      )}
      {teamWarnungen.length > 0 && (
        <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          Nicht alle Teams konnten ausgewertet werden: {teamWarnungen.join('; ')}
        </p>
      )}

      <div className="glass-card mb-6 grid grid-cols-1 gap-4 rounded-xl border-0 p-4 shadow-sm md:grid-cols-3">
        <div>
          <Label htmlFor="season-select" className="text-base font-medium">Saison</Label>
          <NativeSelect
            value={selectedSeason}
            onValueChange={setSelectedSeason}
            disabled={seasons.length === 0}
            placeholder="Saison auswählen"
            options={seasons.map(season => ({ value: season.id, label: season.name }))}
            className="h-12 text-base"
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
            className="h-12 text-base"
          />
        </div>
        
        <div>
          <Label htmlFor="club-select" className="text-base font-medium">Verein</Label>
          <NativeSelect
            value={selectedClub}
            onValueChange={setSelectedClub}
            disabled={clubs.length === 0}
            placeholder="Alle Vereine"
            options={[
              { value: 'all', label: 'Alle Vereine' },
              ...clubs.map(club => ({ value: club.id, label: club.name }))
            ]}
            className="h-12 text-base"
          />
        </div>
      </div>
      
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 mb-8 h-auto sticky top-0 z-10 glass-card border-0 shadow-sm">
          <TabsTrigger value="performance" className="text-xs sm:text-sm p-2">Leistung</TabsTrigger>
          <TabsTrigger value="comparison" className="text-xs sm:text-sm p-2">Teams</TabsTrigger>
          <TabsTrigger value="distribution" className="text-xs sm:text-sm p-2">Geschlecht</TabsTrigger>
          <TabsTrigger value="trend-analysis" className="text-xs sm:text-sm p-2">Trends</TabsTrigger>
        </TabsList>
        
        <div ref={swipeRef} className="touch-pan-y">
        
        <TabsContent value="performance">
          <Card className="glass-card border-0 shadow-md transition-all duration-300 hover:shadow-xl animate-fade-in">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle>Leistungsentwicklung über die Saison</CardTitle>
                <CardDescription>Entwicklung der Ringzahlen der Top 6 Schützen über alle Durchgänge</CardDescription>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => exportChart('shooter-performance-chart', 'Leistungsentwicklung.png')}
                className="w-full sm:w-auto"
              >
                <Download className="h-4 w-4 mr-2" />
                Exportieren
              </Button>
            </CardHeader>
            <CardContent className="pt-6">
              {isLoadingShooterData ? (
                <div className="h-[400px] w-full flex items-center justify-center">
                  <Skeleton className="h-[350px] w-full" />
                </div>
              ) : shooterFehler ? (
                <FehlerKarte meldung={shooterFehler} onRetry={() => setDatenVersuch(v => v + 1)} />
              ) : shooterData.length > 0 ? (
                <div id="shooter-performance-chart" className="h-[400px] w-full rounded-xl border bg-background/40 p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={shooterData}
                      margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis domain={['dataMin - 5', 'dataMax + 5']} />
                      <Tooltip 
                        formatter={(value, name) => {
                          const reihe = shooterReihen.find(r => r.key === name);
                          return [value, reihe?.name ?? name];
                        }}
                      />
                      <Legend 
                        formatter={(value) => {
                          return shooterReihen.find(r => r.key === value)?.name || value;
                        }}
                      />
                      {shooterReihen.map((reihe, index) => (
                        <Line 
                          key={reihe.key}
                          type="monotone" 
                          dataKey={reihe.key} 
                          stroke={COLORS[index % COLORS.length]} 
                          name={reihe.key}
                          connectNulls
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[400px] w-full flex items-center justify-center">
                  <p className="text-muted-foreground">Keine Daten verfügbar. Bitte wählen Sie eine Saison aus.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="comparison">
          <Card className="glass-card border-0 shadow-md transition-all duration-300 hover:shadow-xl animate-fade-in">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle>Mannschaftsvergleich</CardTitle>
                <CardDescription>Durchschnittliche Leistung der Mannschaften in der ausgewählten Liga</CardDescription>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => exportChart('team-comparison-chart', 'Mannschaftsvergleich.png')}
                className="w-full sm:w-auto"
              >
                <Download className="h-4 w-4 mr-2" />
                Exportieren
              </Button>
            </CardHeader>
            <CardContent className="pt-6">
              {isLoadingTeamData ? (
                <div className="h-[400px] w-full flex items-center justify-center">
                  <Skeleton className="h-[350px] w-full" />
                </div>
              ) : teamFehler ? (
                <FehlerKarte meldung={teamFehler} onRetry={() => setDatenVersuch(v => v + 1)} />
              ) : teamData.length > 0 ? (
                <div id="team-comparison-chart" className="h-[400px] w-full rounded-xl border bg-background/40 p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={teamData}
                      margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis domain={['dataMin - 5', 'dataMax + 5']} /> {/* Dynamische Y-Achse */}
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="durchschnitt" name="Durchschnitt">
                        {teamData.map((_entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[400px] w-full flex items-center justify-center">
                  <p className="text-muted-foreground">Keine Daten verfügbar. Bitte wählen Sie eine Saison aus.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="distribution">
          <Card className="glass-card border-0 shadow-md transition-all duration-300 hover:shadow-xl animate-fade-in">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle>Geschlechterverteilung</CardTitle>
                <CardDescription>Verteilung der Schützen nach Geschlecht</CardDescription>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => exportChart('gender-distribution-chart', 'Geschlechterverteilung.png')}
                className="w-full sm:w-auto"
              >
                <Download className="h-4 w-4 mr-2" />
                Exportieren
              </Button>
            </CardHeader>
            <CardContent className="pt-6">
              {isLoadingGenderData ? (
                <div className="h-[400px] w-full flex items-center justify-center">
                  <Skeleton className="h-[350px] w-full" />
                </div>
              ) : genderFehler ? (
                <FehlerKarte meldung={genderFehler} onRetry={() => setDatenVersuch(v => v + 1)} />
              ) : genderData.some(g => g.value > 0) ? (
                <div id="gender-distribution-chart" className="h-[400px] w-full flex justify-center rounded-xl border bg-background/40 p-3">
                  <ResponsiveContainer width="100%" height="100%" className="max-w-md mx-auto">
                    <PieChart>
                      <Pie
                        data={genderData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        outerRadius={120}
                        fill="#8884d8"
                        dataKey="value"
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                      >
                        {genderData.map((_entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => [`${value} Schützen`, '']} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[400px] w-full flex items-center justify-center">
                  <p className="text-muted-foreground">Keine Daten verfügbar. Bitte wählen Sie eine Saison aus.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        {/* Saisons-Tab entfernt - Funktionalität ist auf der Seite /statistik/erweitert verfügbar */}
        
        <TabsContent value="trend-analysis">
          <div className="space-y-6">
            <IntelligentInsights 
              seasonId={selectedSeason} 
              leagueId={selectedLeague} 
              clubId={selectedClub} 
            />
            <TrendAnalysis 
              seasonId={selectedSeason} 
              leagueId={selectedLeague} 
              clubId={selectedClub} 
            />
          </div>
        </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
