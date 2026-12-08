"use client";

import { bestimmeDurchgangszahl } from '@/app/rwk-tabellen/_lib/durchgaenge';
import { useState, useEffect } from 'react';
import { logError, logDebug } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, AlertTriangle, CheckCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase/config';
import { collection, query, where, orderBy } from 'firebase/firestore';
import Link from 'next/link';
import { isLeagueRoundComplete } from '@/lib/services/result-validation';
import { getSeasonSpecificScoresCollection } from '@/lib/utils/collection-names';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { AdminLadeFehler, ladeFehlerText } from '../_components/admin-lade-fehler';

export default function MissingResultsPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [leagues, setLeagues] = useState<any[]>([]);
  const [, setTeams] = useState<any[]>([]);
  const [, setScores] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedLeague, setSelectedLeague] = useState<string>('');
  const [missingResults, setMissingResults] = useState<any[]>([]);
  const [, setNumRounds] = useState<number>(5);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Lade Saisons
  useEffect(() => {
    const loadSeasons = async () => {
      setLoadError(null);
      try {
        const seasonsQuery = query(
          collection(db, 'seasons'),
          where('status', '==', 'Laufend'),
          orderBy('competitionYear', 'desc')
        );
        const snapshot = await getDocsRobust(seasonsQuery);
        const seasonsData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setSeasons(seasonsData);
      } catch (error) {
        logError('Fehler beim Laden der Saisons:', error);
        setLoadError(ladeFehlerText(error));
        toast({
          title: 'Fehler',
          description: 'Saisons konnten nicht geladen werden.',
          variant: 'destructive'
        });
      }
    };

    loadSeasons();
  }, [toast, reloadKey]);

  // Lade Ligen für ausgewählte Saison
  useEffect(() => {
    if (!selectedSeason) {
      setLeagues([]);
      return;
    }

    const loadLeagues = async () => {
      setLoadError(null);
      try {
        const leaguesQuery = query(
          collection(db, 'rwk_leagues'),
          where('seasonId', '==', selectedSeason),
          orderBy('order', 'asc')
        );
        const snapshot = await getDocsRobust(leaguesQuery);
        const leaguesData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setLeagues(leaguesData);
      } catch (error) {
        logError('Fehler beim Laden der Ligen:', error);
        setLoadError(ladeFehlerText(error));
        toast({
          title: 'Fehler',
          description: 'Ligen konnten nicht geladen werden.',
          variant: 'destructive'
        });
      }
    };

    loadLeagues();
  }, [selectedSeason, toast, reloadKey]);

  // Lade Teams und Scores für ausgewählte Liga
  const loadTeamsAndScores = async () => {
    if (!selectedLeague) {
      setTeams([]);
      setScores([]);
      setMissingResults([]);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      // Lade Teams
      const teamsQuery = query(
        collection(db, 'rwk_teams'),
        where('leagueId', '==', selectedLeague)
      );
      const teamsSnapshot = await getDocsRobust(teamsQuery);
      const teamsData = teamsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Array<{ id: string; competitionYear?: number; [key: string]: any }>;
      setTeams(teamsData);

      // Liga-Daten und Rundenzahl lokal ermitteln (setNumRounds wirkt erst im nächsten Render)
      const selectedLeagueData = leagues.find(league => league.id === selectedLeague);
      if (!selectedLeagueData) {
        throw new Error('Liga-Daten nicht gefunden');
      }
      // Gleiche Quelle wie Tabellen und Ergebniseingabe (Luftdruck und Kleinkaliber: 5 Durchgänge)
      const rounds = bestimmeDurchgangszahl(selectedLeagueData.type);
      setNumRounds(rounds);

      // Scores aus der saison-spezifischen Collection; kein stiller Rückfall auf rwk_scores
      const competitionYear = teamsData[0]?.competitionYear
        ?? seasons.find(s => s.id === selectedSeason)?.competitionYear;
      if (!competitionYear) {
        throw new Error('Wettkampfjahr nicht ermittelbar');
      }
      const seasonSpecificCollection = getSeasonSpecificScoresCollection(competitionYear, selectedLeagueData.type);
      logDebug(`Missing Results: Verwende Collection ${seasonSpecificCollection}`);
      const scoresQuery = query(
        collection(db, seasonSpecificCollection),
        where('leagueId', '==', selectedLeague)
      );
      const scoresSnapshot = await getDocsRobust(scoresQuery);
      const scoresData = scoresSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setScores(scoresData);
      
      // Lade alle Schützen für Namen-Auflösung
      const shootersQuery = query(collection(db, 'shooters'));
      const shootersSnapshot = await getDocsRobust(shootersQuery);
      const shootersData = shootersSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      const shootersMap = new Map(shootersData.map(s => [s.id, s]));

      // Analysiere fehlende Ergebnisse
      analyzeResults(teamsData, scoresData, shootersMap, rounds);
    } catch (error) {
      logError('Fehler beim Laden der Teams und Scores:', error);
      setLoadError(ladeFehlerText(error));
      setMissingResults([]);
      toast({
        title: 'Fehler',
        description: 'Teams und Ergebnisse konnten nicht geladen werden.',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  // Analysiere Ergebnisse und finde fehlende
  const analyzeResults = (teamsData: any[], scoresData: any[], shootersMap: Map<string, any>, numRounds: number) => {
    const missing: any[] = [];
    
    // Für jeden Durchgang prüfen
    for (let round = 1; round <= numRounds; round++) {
      // Prüfe, ob der Durchgang als vollständig markiert ist
      const isComplete = isLeagueRoundComplete(teamsData, round, scoresData);
      
      // Finde fehlende Ergebnisse für diesen Durchgang
      const missingForRound = findMissingResultsWithNames(teamsData, round, scoresData, shootersMap);
      
      if (missingForRound.length > 0) {
        missing.push({
          round,
          isMarkedComplete: isComplete,
          missingResults: missingForRound
        });
      }
    }
    
    setMissingResults(missing);
  };
  
  // Lokale Funktion mit Schützen-Namen-Auflösung
  const findMissingResultsWithNames = (
    teams: any[],
    durchgang: number,
    allScores: any[],
    shootersMap: Map<string, any>
  ) => {
    const missingResults = [];
    
    for (const team of teams) {
      const shooterIds = team.shooterIds || [];
      
      for (const shooterId of shooterIds) {
        const hasResult = allScores.some(score => 
          score.shooterId === shooterId && 
          score.durchgang === durchgang && 
          typeof score.totalRinge === 'number'
        );
        
        if (!hasResult) {
          const shooter = shootersMap.get(shooterId);
          const shooterName = shooter 
            ? (shooter.firstName && shooter.lastName 
                ? `${shooter.firstName} ${shooter.lastName}` 
                : shooter.name || 'Unbekannter Schütze')
            : 'Unbekannter Schütze';
          
          missingResults.push({
            teamId: team.id,
            teamName: team.name || 'Unbekanntes Team',
            shooterId,
            shooterName
          });
        }
      }
    }
    
    return missingResults;
  };

  // Effekt zum Laden der Teams und Scores, wenn sich die ausgewählte Liga ändert
  useEffect(() => {
    if (selectedLeague) {
      loadTeamsAndScores();
    }
  }, [selectedLeague]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-primary">Fehlende Ergebnisse prüfen</h1>
          <p className="text-muted-foreground">Identifiziert fehlende Ergebnisse in abgeschlossenen Durchgängen</p>
        </div>
        <Link href="/admin">
          <Button variant="outline">Zurück zum Dashboard</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Auswahl</CardTitle>
          <CardDescription>Wählen Sie eine Saison und Liga aus, um fehlende Ergebnisse zu prüfen</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium mb-1 block">Saison</label>
              <NativeSelect
                value={selectedSeason}
                onValueChange={setSelectedSeason}
                placeholder="Saison auswählen"
                options={seasons.map(season => ({
                  value: season.id,
                  label: `${season.competitionYear} - ${season.name} (${season.type})`
                }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Liga</label>
              <NativeSelect
                value={selectedLeague}
                onValueChange={setSelectedLeague}
                disabled={!selectedSeason || leagues.length === 0}
                placeholder={!selectedSeason ? "Erst Saison auswählen" : "Liga auswählen"}
                options={leagues.map(league => ({
                  value: league.id,
                  label: `${league.name} (${league.type})`
                }))}
              />
            </div>
          </div>
          
          <div className="mt-4">
            <Button 
              onClick={loadTeamsAndScores} 
              disabled={!selectedLeague || loading}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ergebnisse prüfen
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center p-8">
          <Loader2 className="h-8 w-8 animate-spin text-primary mr-2" />
          <p>Lade und analysiere Ergebnisse...</p>
        </div>
      ) : (
        <>
          {loadError && <AdminLadeFehler meldung={loadError} onRetry={() => { setReloadKey(k => k + 1); if (selectedLeague) loadTeamsAndScores(); }} />}
          {selectedLeague && !loadError && missingResults.length === 0 && (
            <Card className="bg-green-50 border-green-200">
              <CardHeader>
                <CardTitle className="text-green-800 flex items-center">
                  <CheckCircle className="mr-2 h-5 w-5" />
                  Alle Ergebnisse vollständig
                </CardTitle>
              </CardHeader>
              <CardContent className="text-green-700">
                <p>Es wurden keine fehlenden Ergebnisse in den Durchgängen gefunden.</p>
              </CardContent>
            </Card>
          )}

          {missingResults.map((item, index) => (
            <Card key={index} className={item.isMarkedComplete ? "border-red-300 bg-red-50" : ""}>
              <CardHeader>
                <CardTitle className={`flex items-center ${item.isMarkedComplete ? "text-red-800" : ""}`}>
                  {item.isMarkedComplete && <AlertTriangle className="mr-2 h-5 w-5 text-red-600" />}
                  Durchgang {item.round}
                  {item.isMarkedComplete && " (Als abgeschlossen markiert trotz fehlender Ergebnisse!)"}
                </CardTitle>
                <CardDescription className={item.isMarkedComplete ? "text-red-700" : ""}>
                  {item.missingResults.length} fehlende Ergebnisse
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Team</TableHead>
                      <TableHead>Schütze</TableHead>
                      <TableHead className="text-right">Aktion</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {item.missingResults.map((missing: any, i: number) => (
                      <TableRow key={i}>
                        <TableCell>{missing.teamName}</TableCell>
                        <TableCell>{missing.shooterName}</TableCell>
                        <TableCell className="text-right">
                          <Button 
                            variant="outline" 
                            size="sm"
                            asChild
                          >
                            <Link href={`/admin/results?teamId=${missing.teamId}&round=${item.round}`}>
                              Ergebnis eintragen
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
