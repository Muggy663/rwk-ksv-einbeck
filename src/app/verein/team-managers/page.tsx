"use client"; // Ganz wichtig für Next.js App Router, damit React Hooks funktionieren

import { useState, useEffect } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { NativeSelect } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Mail, Phone, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useVereinAuth } from '@/app/verein/layout';
import { db } from '@/lib/firebase/config';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { Button } from '@/components/ui/button';
import { BackButton } from '@/components/ui/back-button';

interface TeamManager {
  id: string;
  teamId: string;
  teamName: string;
  leagueId: string;
  leagueName: string;
  captainName?: string;
  captainEmail?: string;
  captainPhone?: string;
}

// Firestore erlaubt max. 30 Werte je 'in'-Query. Diese Hilfsfunktion teilt
// größere Listen in Blöcke und führt die Abfrage je Block aus.
async function queryTeamsByLeagueIds(
  dbInstance: typeof db,
  leagueIds: string[],
  clubId?: string
): Promise<Array<{ id: string; data: any }>> {
  const treffer: Array<{ id: string; data: any }> = [];
  for (let i = 0; i < leagueIds.length; i += 30) {
    const block = leagueIds.slice(i, i + 30);
    const bedingungen = [where('leagueId', 'in', block)];
    if (clubId) bedingungen.push(where('clubId', '==', clubId));
    const snap = await getDocsRobust(query(collection(dbInstance, 'rwk_teams'), ...bedingungen));
    snap.forEach((d) => treffer.push({ id: d.id, data: d.data() }));
  }
  return treffer;
}

export default function TeamManagersPage() {
  const { toast } = useToast();
  // Aktiven Verein aus dem Vereins-Kontext nutzen (folgt dem Club-Switcher bei
  // Mehrfach-Vereins-Nutzern), konsistent zur Ergebnis-Seite.
  const { currentClubId, assignedClubId } = useVereinAuth();
  const activeClubId = currentClubId || assignedClubId || undefined;
  const [seasons, setSeasons] = useState<Array<{ id: string; name: string; year: number }>>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [leagues, setLeagues] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedLeague, setSelectedLeague] = useState<string>(''); // Leerstring bedeutet "Alle Ligen"
  const [teamManagers, setTeamManagers] = useState<TeamManager[]>([]);
  const [filteredManagers, setFilteredManagers] = useState<TeamManager[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  // Zähler für "Erneut versuchen"
  const [neuLadenZaehler, setNeuLadenZaehler] = useState(0);

  // --- Effekt zum Laden der verfügbaren Saisons ---
  useEffect(() => {
    const fetchSeasons = async () => {
      try {
        const seasonsQuery = query(
          collection(db, 'seasons'),
          where('status', '==', 'Laufend'),
          orderBy('competitionYear', 'desc')
        );

        const snapshot = await getDocsRobust(seasonsQuery);
        const seasonsData = snapshot.docs.map(doc => ({
          id: doc.id,
          name: doc.data().name,
          year: doc.data().competitionYear
        }));

        setSeasons(seasonsData);
        setLadeFehler(null);

        // Automatisch die neueste Saison auswählen und dabei den Liga-Filter zurücksetzen
        if (seasonsData.length > 0) {
          setSelectedSeason(seasonsData[0].id);
          setSelectedLeague(''); // Wichtig: Liga-Auswahl zurücksetzen beim Saisonwechsel
        }
      } catch (error) {
        logError('Fehler beim Laden der Saisons:', error);
        setLadeFehler('Die Saisons konnten nicht geladen werden.');
        toast({
          title: 'Fehler',
          description: 'Die Saisons konnten nicht geladen werden.',
          variant: 'destructive'
        });
      }
    };

    fetchSeasons();
  }, [toast, neuLadenZaehler]);

  // --- Effekt zum Laden von Ligen und Mannschaftsführern für die ausgewählte Saison/Liga ---
  useEffect(() => {
    if (!selectedSeason) return; // Nur ausführen, wenn eine Saison ausgewählt ist

    // Veraltete Antworten bei schnellem Wechsel von Saison/Liga verwerfen
    let abgebrochen = false;
    const fetchLeaguesAndManagers = async () => {
      setIsLoading(true);
      setLadeFehler(null);
      try {
        // 1. Ligen für die ausgewählte Saison laden
        const leaguesQuery = query(
          collection(db, 'rwk_leagues'),
          where('seasonId', '==', selectedSeason)
        );

        const leaguesSnapshot = await getDocsRobust(leaguesQuery);
        if (abgebrochen) return;
        const leaguesData = leaguesSnapshot.docs.map(doc => ({
          id: doc.id,
          name: doc.data().name
        }));
        setLeagues(leaguesData);

        const leagueIds = leaguesData.map(league => league.id);
        const leaguesMap = new Map(
          leaguesData.map(league => [league.id, league.name])
        );

        if (leagueIds.length === 0) {
          setTeamManagers([]);
          setFilteredManagers([]);
          setIsLoading(false);
          return;
        }

        // 2. Erst eigene Teams finden, um die Ligen zu ermitteln, in denen der Verein schießt
        const ownTeams = await queryTeamsByLeagueIds(
          db,
          leagueIds,
          activeClubId
        );
        if (abgebrochen) return;
        const ownLeagueIds = [...new Set(ownTeams.map(t => t.data.leagueId))];

        if (ownLeagueIds.length === 0) {
          setTeamManagers([]);
          setFilteredManagers([]);
          setIsLoading(false);
          return;
        }

        // 3. Alle Teams in den Ligen laden, in denen der eigene Verein auch schießt
        let teams: Array<{ id: string; data: any }>;
        if (selectedLeague) {
          // Wenn eine spezifische Liga ausgewählt ist, prüfe ob der Verein in dieser Liga schießt
          if (!ownLeagueIds.includes(selectedLeague)) {
            // Verein schießt nicht in dieser Liga
            setTeamManagers([]);
            setFilteredManagers([]);
            setIsLoading(false);
            return;
          }
          teams = await queryTeamsByLeagueIds(db, [selectedLeague]);
          if (abgebrochen) return;
        } else {
          // Alle Teams in Ligen, in denen der Verein schießt
          teams = await queryTeamsByLeagueIds(db, ownLeagueIds);
          if (abgebrochen) return;
        }

        const managersData: TeamManager[] = teams.map(({ id, data: teamData }) => ({
          id,
          teamId: id,
          teamName: teamData.name || 'Unbenanntes Team',
          leagueId: teamData.leagueId,
          leagueName: leaguesMap.get(teamData.leagueId) || 'Unbekannte Liga',
          captainName: teamData.captainName,
          captainEmail: teamData.captainEmail,
          captainPhone: teamData.captainPhone,
        }));

        setTeamManagers(managersData);
        setFilteredManagers(managersData); // Initial alle geladenen Manager anzeigen
      } catch (error) {
        if (abgebrochen) return;
        logError('Fehler beim Laden der Mannschaftsführer:', error);
        setTeamManagers([]);
        setFilteredManagers([]);
        setLadeFehler('Die Mannschaftsführer konnten nicht geladen werden.');
        toast({
          title: 'Fehler',
          description: 'Die Mannschaftsführer konnten nicht geladen werden.',
          variant: 'destructive'
        });
      } finally {
        if (!abgebrochen) setIsLoading(false);
      }
    };

    fetchLeaguesAndManagers();
    return () => { abgebrochen = true; };
    // Abhängigkeiten: Führt diesen Effekt bei Änderungen der Saison oder der Liga aus
  }, [selectedSeason, selectedLeague, activeClubId, toast, neuLadenZaehler]);

  // --- Effekt zur clientseitigen Filterung (Suche) ---
  useEffect(() => {
    let currentFilteredManagers = teamManagers;

    // Filter nach Suchbegriff (wird auf die bereits von der Datenbank vor-gefilterten Manager angewendet)
    if (searchTerm.trim()) {
      const lowerSearchTerm = searchTerm.toLowerCase();
      currentFilteredManagers = currentFilteredManagers.filter(manager => {
        const nameMatch = (manager.captainName || '').toLowerCase().includes(lowerSearchTerm);
        const teamMatch = manager.teamName.toLowerCase().includes(lowerSearchTerm);
        const leagueMatch = manager.leagueName.toLowerCase().includes(lowerSearchTerm);
        return nameMatch || teamMatch || leagueMatch;
      });
    }

    setFilteredManagers(currentFilteredManagers);
    // Abhängigkeiten: Führt diesen Effekt bei Änderungen des Suchbegriffs oder der TeamManager (z.B. nach Saison/Liga-Wechsel) aus
  }, [searchTerm, teamManagers]);

  return (
    <div className="space-y-4 md:space-y-6 px-2 md:px-0">
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <BackButton className="mr-2" fallbackHref="/verein/dashboard" />
          <div>
            <h1 className="text-xl md:text-3xl font-bold text-primary">Mannschaftsführer</h1>
            <p className="text-sm md:text-base text-muted-foreground">
              Übersicht aller Mannschaftsführer in Ligen, in denen dein Verein auch schießt.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-1 md:grid-cols-3">
        {/* Saison-Filter */}
        <div>
          <Label htmlFor="season-select">Saison</Label>
          <NativeSelect
            value={selectedSeason}
            onValueChange={setSelectedSeason}
            disabled={seasons.length === 0}
            placeholder="Saison auswählen"
            options={seasons.map(season => ({ value: season.id, label: season.name }))}
            className="w-full"
          />
        </div>

        {/* Liga-Filter */}
        <div>
          <Label htmlFor="league-select">Liga</Label>
          <NativeSelect
            value={selectedLeague}
            onValueChange={(value) => setSelectedLeague(value === 'all' ? '' : value)}
            disabled={leagues.length === 0}
            placeholder="Alle Ligen"
            options={[
              { value: "all", label: "Alle Ligen" },
              ...leagues.map(league => ({ value: league.id, label: league.name }))
            ]}
            className="w-full"
          />
        </div>
        
        {/* Suchfeld */}
        <div>
          <Label htmlFor="search">Suche</Label>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              id="search"
              placeholder="Nach Name, Team oder Liga suchen"
              className="pl-8"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Ladeanzeige oder Tabelle der Mannschaftsführer */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
          <p>Lade Mannschaftsführer...</p>
        </div>
      ) : ladeFehler ? (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive">Daten konnten nicht geladen werden</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">{ladeFehler} Bitte Internetverbindung prüfen. Das ist keine leere Liste.</p>
            <Button type="button" onClick={() => setNeuLadenZaehler(z => z + 1)}>Erneut versuchen</Button>
          </CardContent>
        </Card>
      ) : filteredManagers.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Mannschaftsführer</CardTitle>
            <CardDescription>
              {filteredManagers.length} Mannschaftsführer gefunden
            </CardDescription>
          </CardHeader>
          <CardContent className="p-3 md:p-6">
            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Team</TableHead>
                    <TableHead>Liga</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Kontakt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredManagers.map(manager => (
                    <TableRow key={manager.id}>
                      <TableCell className="font-medium">{manager.teamName}</TableCell>
                      <TableCell>{manager.leagueName}</TableCell>
                      <TableCell>
                        {manager.captainName || 'Nicht angegeben'}
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          {manager.captainEmail && (
                            <div className="flex items-center text-sm">
                              <Mail className="h-4 w-4 mr-2 text-muted-foreground" />
                              <a href={`mailto:${manager.captainEmail}`} className="text-primary hover:underline break-all">
                                {manager.captainEmail}
                              </a>
                            </div>
                          )}
                          {manager.captainPhone && (
                            <div className="flex items-center text-sm">
                              <Phone className="h-4 w-4 mr-2 text-muted-foreground" />
                              <a href={`tel:${manager.captainPhone.replace(/\s/g, '')}`} className="text-primary hover:underline">
                                {manager.captainPhone}
                              </a>
                            </div>
                          )}
                          {!manager.captainEmail && !manager.captainPhone && (
                            <span className="text-sm text-muted-foreground">Keine Kontaktdaten</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            
            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {filteredManagers.map(manager => (
                <Card key={manager.id} className="border">
                  <CardContent className="p-3">
                    <div className="space-y-2">
                      <div>
                        <h3 className="font-medium text-sm">{manager.teamName}</h3>
                        <p className="text-xs text-muted-foreground">{manager.leagueName}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium">
                          {manager.captainName || 'Nicht angegeben'}
                        </p>
                      </div>
                      <div className="space-y-1">
                        {manager.captainEmail && (
                          <div className="flex items-center text-xs">
                            <Mail className="h-3 w-3 mr-2 text-muted-foreground" />
                            <a href={`mailto:${manager.captainEmail}`} className="text-primary hover:underline break-all">
                              {manager.captainEmail}
                            </a>
                          </div>
                        )}
                        {manager.captainPhone && (
                          <div className="flex items-center text-xs">
                            <Phone className="h-3 w-3 mr-2 text-muted-foreground" />
                            <a href={`tel:${manager.captainPhone.replace(/\s/g, '')}`} className="text-primary hover:underline">
                              {manager.captainPhone}
                            </a>
                          </div>
                        )}
                        {!manager.captainEmail && !manager.captainPhone && (
                          <span className="text-xs text-muted-foreground">Keine Kontaktdaten</span>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Keine Mannschaftsführer gefunden</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Für die ausgewählte Saison {selectedLeague && `und Liga ${leagues.find(l => l.id === selectedLeague)?.name}`} wurden keine Mannschaftsführer gefunden oder es sind keine Mannschaften in aktiven Ligen vorhanden.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
