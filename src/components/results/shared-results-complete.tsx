"use client";
import { bestimmeDurchgangszahl } from '@/app/rwk-tabellen/_lib/durchgaenge';
import { useState, useEffect, useCallback, useRef } from 'react';
import { speichereZwischenliste, ladeZwischenliste, archiviereZwischenliste, ladeArchivierteZwischenliste, loescheArchivierteZwischenliste, archivAlsText } from '@/lib/results/zwischenliste-speicher';
import { browserDownload } from '@/lib/utils/share-or-download';
import { logError, logWarn, logInfo, logDebug } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CheckSquare, PlusCircle, Trash2, Loader, AlertCircle, ToggleLeft, ToggleRight, CheckCircle, Camera, Zap, AlertTriangle } from 'lucide-react';
import { HandzettelOCR, type OCRMatchResult } from '@/components/ui/handzettel-ocr-simple';
import { BackButton } from '@/components/ui/back-button';
import { createProgressToast } from '@/components/ui/progress-toast';
import { Checkbox } from "@/components/ui/checkbox";
import type { Season, League, Team, Shooter, PendingScoreEntry, ScoreEntry } from '@/types/rwk';
import { getLeagueShotConfig } from '@/lib/utils/league-shot-config';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase/config';
import { plausibilityService } from '@/lib/services/plausibility-service';
import Link from 'next/link';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { collection, getDoc, query, where, orderBy, writeBatch, serverTimestamp, doc, Timestamp, documentId } from 'firebase/firestore';
import { getSeasonSpecificScoresCollection } from '@/lib/utils/collection-names';

const SEASONS_COLLECTION = "seasons";
const LEAGUES_COLLECTION = "rwk_leagues";
const TEAMS_COLLECTION = "rwk_teams";
const SHOOTERS_COLLECTION = "shooters";
const SCORES_COLLECTION = "rwk_scores";
const LEAGUE_UPDATES_COLLECTION = "league_updates";

interface SharedResultsPageProps {
  userRole: 'admin' | 'sportleiter' | 'mannschaftsfuehrer';
  backHref: string;
  dashboardHref: string;
  clubId?: string;
}

function bestimmeDurchgangszahlSicher(typ: string): number {
  try { return bestimmeDurchgangszahl(typ); } catch { return 5; }
}

export default function SharedResultsPage({ 
  userRole, 
  backHref, 
  dashboardHref, 
  clubId 
}: SharedResultsPageProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [allSeasons, setAllSeasons] = useState<Season[]>([]);
  const [availableRunningSeasons, setAvailableRunningSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [allLeagues, setAllLeagues] = useState<League[]>([]);
  const [availableLeaguesForSeason, setAvailableLeaguesForSeason] = useState<League[]>([]);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('');
  // Durchgänge je Liga: Luftdruck (LG-Gruppe) 4, Kleinkaliber 5 (muss NACH selectedLeagueId stehen)
  const gewaehlteLigaTyp = availableLeaguesForSeason.find(l => l.id === selectedLeagueId)?.type;
  // Luftdruck und Kleinkaliber haben je 5 Durchgänge (gleiche Quelle wie die Tabellen)
  const anzahlDurchgaenge = gewaehlteLigaTyp ? bestimmeDurchgangszahlSicher(gewaehlteLigaTyp) : 5;
  const [allTeamsInSelectedLeague, setAllTeamsInSelectedLeague] = useState<Team[]>([]);
  // Vereine tragen für die ganze Liga ein (auch den Gegner). Als Nachweis, dass der eigene Verein in
  // dieser Liga mitschießt, wird eine eigene Mannschaft der Liga mitgespeichert (Admin: nicht nötig).
  const meldendeTeam = (): { meldendeTeamId?: string } => {
    if (userRole === 'admin' || !clubId) return {};
    const eigene = allTeamsInSelectedLeague.find(t => t.clubId === clubId);
    return eigene?.id ? { meldendeTeamId: eigene.id } : {};
  };
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [allShootersFromDB, setAllShootersFromDB] = useState<Shooter[]>([]);
  const [shootersOfSelectedTeam, setShootersOfSelectedTeam] = useState<Shooter[]>([]);
  const [availableShootersForDropdown, setAvailableShootersForDropdown] = useState<Shooter[]>([]);
  const [selectedShooterId, setSelectedShooterId] = useState<string>('');
  const [selectedRound, setSelectedRound] = useState<string>('');
  const [resultType, setResultType] = useState<'regular' | 'pre' | 'post'>("regular");
  const [score, setScore] = useState<string>('');
  const [pendingScores, setPendingScores] = useState<PendingScoreEntry[]>([]);
  const [justSavedScoreIdentifiers, setJustSavedScoreIdentifiers] = useState<{ shooterId: string; durchgang: number }[]>([]);
  const [existingScoresForTeamAndRound, setExistingScoresForTeamAndRound] = useState<ScoreEntry[]>([]);
  const [isLoadingMasterData, setIsLoadingMasterData] = useState(true);
  const [isLoadingLeagues, setIsLoadingLeagues] = useState(false);
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  const [isLoadingShooters, setIsLoadingShooters] = useState(false);
  const [isSubmittingScores, setIsSubmittingScores] = useState(false);
  // Sperre gegen Doppeltipp: greift sofort, auch bevor der State neu gerendert ist
  const speichertGeradeRef = useRef(false);
  // Aktuelle Auswahl für Hintergrund-Nacharbeiten (dürfen keine neuere Auswahl überschreiben)
  const auswahlRef = useRef({ seasonId: '', leagueId: '' });
  // Zwischenliste nur einmal je Nutzer aus dem Gerät wiederherstellen
  const wiederhergestelltFuerRef = useRef<string | null>(null);
  const [editMode, setEditMode] = useState(userRole === 'admin');
  const [showOCR, setShowOCR] = useState(false);
  const [handzettelFiles, setHandzettelFiles] = useState<File[]>([]);
  // Index der Handzettel-Seite, die die OCR gerade verarbeitet. Mehrere
  // fotografierte Seiten werden nacheinander ausgelesen (0-basiert).
  const [ocrPageIndex, setOcrPageIndex] = useState(0);
  const [attachOnly, setAttachOnly] = useState(false);

  // Stammdaten konnten nicht geladen werden (z. B. schlechte Verbindung): statt einer leeren Seite Hinweis + "Erneut laden"
  const [masterDataFehler, setMasterDataFehler] = useState<string | null>(null);

  const fetchMasterData = useCallback(async () => {
    setIsLoadingMasterData(true);
    setMasterDataFehler(null);
    try {
      const seasonsSnapshot = await getDocsRobust(query(collection(db, SEASONS_COLLECTION), orderBy("competitionYear", "desc")), { zeitlimitMs: 45000 });
      const fetchedSeasons = seasonsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Season)).filter(s => s.id);
      setAllSeasons(fetchedSeasons);
      const running = fetchedSeasons.filter(s => s.status === 'Laufend');
      setAvailableRunningSeasons(running);
      if (running.length === 1 && !selectedSeasonId) {
        setSelectedSeasonId(running[0].id);
      }

      const leaguesSnapshot = await getDocsRobust(query(collection(db, LEAGUES_COLLECTION), orderBy("name", "asc")), { zeitlimitMs: 45000 });
      setAllLeagues(leaguesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as League)).filter(l => l.id));
      
      const shootersSnapshot = await getDocsRobust(query(collection(db, SHOOTERS_COLLECTION), orderBy("name", "asc")), { zeitlimitMs: 45000 });
      setAllShootersFromDB(shootersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shooter)).filter(s => s.id));

    } catch (error) {
      logError("Error fetching master data: ", error);
      setMasterDataFehler((error as Error).message || 'Unbekannter Fehler');
      toast({ title: "Fehler beim Laden der Stammdaten", description: (error as Error).message, variant: "destructive" });
    } finally {
      setIsLoadingMasterData(false);
    }
  }, [toast]); 

  useEffect(() => { fetchMasterData(); }, [fetchMasterData]);
  useEffect(() => {setSelectedLeagueId(''); setSelectedTeamId(''); setSelectedShooterId(''); setSelectedRound(''); setPendingScores([]); setJustSavedScoreIdentifiers([]); setExistingScoresForTeamAndRound([]); }, [selectedSeasonId]);

  // Archivierte Ergebnisse (abgeschlossene Saison) anzeigen, bis sie weitergegeben oder verworfen sind
  const [archiv, setArchiv] = useState<PendingScoreEntry[]>([]);
  useEffect(() => {
    setArchiv(user?.uid ? ladeArchivierteZwischenliste(user.uid) : []);
  }, [user?.uid]);

  // Zwischenliste aus dem Gerät wiederherstellen (nach Abmeldung, App-Neustart oder Absturz).
  // Muss NACH dem Effekt oben stehen: Der leert die Liste bei Saisonwechsel, dieser füllt sie danach.
  useEffect(() => {
    if (!user?.uid || isLoadingMasterData) return;
    // Ohne Stammdaten lässt sich nicht entscheiden, ob die Saison noch läuft: nichts festlegen,
    // sonst würde die (leere) Liste die Sicherung überschreiben.
    if (masterDataFehler || allSeasons.length === 0) return;
    if (wiederhergestelltFuerRef.current === user.uid) return;
    const gespeichert = ladeZwischenliste(user.uid);
    const saisonId = gespeichert[0]?.seasonId;
    if (!saisonId) {
      wiederhergestelltFuerRef.current = user.uid;
      return;
    }
    if (!availableRunningSeasons.some(s => s.id === saisonId)) {
      // Saison läuft nicht mehr: nicht wiederherstellen, aber ins Archiv verschieben,
      // damit neue Eingaben die alte Sicherung nicht überschreiben.
      archiviereZwischenliste(user.uid);
      setArchiv(ladeArchivierteZwischenliste(user.uid));
      wiederhergestelltFuerRef.current = user.uid;
      toast({
        title: 'Nicht gespeicherte Ergebnisse gefunden',
        description: 'Sie gehören zu einer Saison, die nicht mehr läuft. Sie stehen unten und lassen sich als Datei an den RWK-Leiter weitergeben.',
        variant: 'destructive',
      });
      return;
    }
    if (selectedSeasonId !== saisonId) {
      setSelectedSeasonId(saisonId); // Effekt läuft nach dem Saisonwechsel erneut
      return;
    }
    wiederhergestelltFuerRef.current = user.uid;
    const passend = gespeichert.filter(e => e.seasonId === saisonId);
    setPendingScores(passend);
    toast({
      title: `${passend.length} noch nicht gespeicherte Ergebnisse wiederhergestellt`,
      description: 'Bitte prüfen und mit „Ergebnisse speichern“ übertragen.',
    });
  }, [user?.uid, isLoadingMasterData, masterDataFehler, allSeasons.length, selectedSeasonId, availableRunningSeasons, toast]);

  // Zwischenliste bei jeder Änderung im Gerät sichern (erst nach der Wiederherstellung)
  useEffect(() => {
    if (!user?.uid || wiederhergestelltFuerRef.current !== user.uid) return;
    speichereZwischenliste(user.uid, pendingScores);
  }, [pendingScores, user?.uid]);

  useEffect(() => {
    auswahlRef.current = { seasonId: selectedSeasonId, leagueId: selectedLeagueId };
  }, [selectedSeasonId, selectedLeagueId]);
  useEffect(() => {setSelectedTeamId(''); setSelectedShooterId(''); setSelectedRound(''); setJustSavedScoreIdentifiers([]); setExistingScoresForTeamAndRound([]); }, [selectedLeagueId]);
  useEffect(() => {setSelectedShooterId(''); setJustSavedScoreIdentifiers([]); setExistingScoresForTeamAndRound([]); }, [selectedTeamId]);
  useEffect(() => {setSelectedShooterId(''); setScore(''); setExistingScoresForTeamAndRound([]);}, [selectedRound]);

  // Auswahl immer mit der angezeigten Liste abgleichen. Die Liste wird erst sofort (ohne Server) und dann
  // mit den gespeicherten Ergebnissen berechnet. Fiel der automatisch gewählte Schütze dabei heraus (hat schon
  // ein Ergebnis), blieb er intern gewählt, während das Auswahlfeld einen anderen Namen zeigte.
  // Folge: "Zur Liste hinzufügen" meldete "X hat bereits ein Ergebnis", obwohl Y angezeigt war.
  useEffect(() => {
    if (availableShootersForDropdown.length === 0) {
      if (selectedShooterId && !isLoadingShooters) setSelectedShooterId('');
      return;
    }
    if (!availableShootersForDropdown.some(sh => sh.id === selectedShooterId)) {
      setSelectedShooterId(availableShootersForDropdown[0].id);
    }
  }, [availableShootersForDropdown, selectedShooterId, isLoadingShooters]);

  useEffect(() => {
    if (selectedSeasonId && allLeagues.length > 0) {
      setIsLoadingLeagues(true);
      
      // Für Vereinsbenutzer: Nur Ligen laden, in denen der Verein Teams hat
      if (userRole !== 'admin' && clubId) {
        const fetchLeaguesForClub = async () => {
          try {
            const currentSeason = allSeasons.find(s => s.id === selectedSeasonId);
            if (!currentSeason) {
              setAvailableLeaguesForSeason([]);
              setIsLoadingLeagues(false);
              return;
            }
            
            // Teams des Vereins für diese Saison laden
            const teamsQuery = query(
              collection(db, TEAMS_COLLECTION),
              where("clubId", "==", clubId),
              where("competitionYear", "==", currentSeason.competitionYear)
            );
            const teamsSnapshot = await getDocsRobust(teamsQuery);
            const clubTeams = teamsSnapshot.docs.map(doc => doc.data() as Team);
            
            // Eindeutige Liga-IDs des Vereins
            const clubLeagueIds = [...new Set(clubTeams.map(team => team.leagueId).filter(Boolean))];
            
            // Nur Ligen anzeigen, in denen der Verein Teams hat
            const filteredLeagues = allLeagues
              .filter(l => l.seasonId === selectedSeasonId && clubLeagueIds.includes(l.id))
              .sort((a,b) => (a.order || 0) - (b.order || 0));
            
            setAvailableLeaguesForSeason(filteredLeagues);
          } catch (error) {
            logError("Error fetching leagues for club:", error);
            setAvailableLeaguesForSeason([]);
          } finally {
            setIsLoadingLeagues(false);
          }
        };
        
        fetchLeaguesForClub();
      } else {
        // Admin: Alle Ligen anzeigen
        const leaguesForSeason = allLeagues.filter(l => l.seasonId === selectedSeasonId).sort((a,b) => (a.order || 0) - (b.order || 0));
        setAvailableLeaguesForSeason(leaguesForSeason);
        setIsLoadingLeagues(false);
      }
    } else {
      setAvailableLeaguesForSeason([]);
    }
  }, [selectedSeasonId, allLeagues, userRole, clubId, allSeasons]);

  // Schützen laden
  useEffect(() => {
    if (selectedTeamId && allShootersFromDB.length > 0 && !isLoadingTeams) {
      setIsLoadingShooters(true);
      const currentTeam = allTeamsInSelectedLeague.find(t => t.id === selectedTeamId);
      const shooterIds = currentTeam?.shooterIds?.filter(id => id) || [];
      
      if (shooterIds.length > 0) {
        const shooters = allShootersFromDB.filter(sh => shooterIds.includes(sh.id));
        setShootersOfSelectedTeam(shooters);
        setAvailableShootersForDropdown(shooters);

        // Die Schützenliste wird nur einmal beim Öffnen der Seite geladen. Ist
        // ein Schütze der Mannschaft dort nicht enthalten (z. B. erst danach
        // zugeordnet, Seite war lange offen), frisch aus der DB nachladen,
        // statt ihn zu verschweigen.
        const missingIds = shooterIds.filter(id => !allShootersFromDB.some(sh => sh.id === id));
        if (missingIds.length > 0) {
          (async () => {
            try {
              const loaded: Shooter[] = [];
              for (let i = 0; i < missingIds.length; i += 30) {
                const chunk = missingIds.slice(i, i + 30);
                const snap = await getDocsRobust(query(collection(db, SHOOTERS_COLLECTION), where(documentId(), 'in', chunk)));
                snap.docs.forEach(d => loaded.push({ id: d.id, ...d.data() } as Shooter));
              }
              if (loaded.length > 0) {
                // Zur globalen Liste hinzufügen; dadurch läuft dieser Effekt erneut
                // und die Mannschaft zeigt nun alle Schützen.
                setAllShootersFromDB(prev => [
                  ...prev,
                  ...loaded.filter(l => !prev.some(p => p.id === l.id)),
                ]);
              }
            } catch (error) {
              logError('Nachladen fehlender Schützen fehlgeschlagen:', error);
            }
          })();
        }
      } else {
        setShootersOfSelectedTeam([]);
        setAvailableShootersForDropdown([]);
      }
      setIsLoadingShooters(false);
    } else {
      setShootersOfSelectedTeam([]);
      setAvailableShootersForDropdown([]);
    }
  }, [selectedTeamId, allShootersFromDB, allTeamsInSelectedLeague, isLoadingTeams]);
  
  // Verfügbare Schützen für Dropdown filtern (ohne bereits erfasste Ergebnisse)
  useEffect(() => {
    let cancelled = false; // veraltete Antworten (Team/Durchgang inzwischen gewechselt) verwerfen
    if (selectedTeamId && selectedRound && shootersOfSelectedTeam.length > 0) {
      // Im Bearbeitungsmodus alle Schützen anzeigen
      if (editMode) {
        setAvailableShootersForDropdown(shootersOfSelectedTeam);
        return;
      }
      
      const parsedRound = parseInt(selectedRound, 10);

      // Sofort (ohne Netzwerk) aus dem bekannten Stand berechnen, damit Dropdown und
      // automatische Schützenwahl nicht von der Serverantwort abhängen. Bei schlechter
      // Verbindung (z. B. iPhone) blieb das Feld sonst leer und "Zur Liste" gesperrt.
      // Die Serverantwort unten verfeinert die Liste anschließend.
      const belegtLokal = new Set<string>();
      existingScoresForTeamAndRound.forEach(es => {
        if (es.teamId === selectedTeamId && es.durchgang === parsedRound) belegtLokal.add(es.shooterId);
      });
      pendingScores.forEach(ps => {
        if (ps.teamId === selectedTeamId && ps.durchgang === parsedRound) belegtLokal.add(ps.shooterId);
      });
      justSavedScoreIdentifiers.forEach(js => {
        if (js.durchgang === parsedRound) belegtLokal.add(js.shooterId);
      });
      const sofortVerfuegbar = shootersOfSelectedTeam.filter(shooter => !belegtLokal.has(shooter.id));
      setAvailableShootersForDropdown(sofortVerfuegbar);
      if (!selectedShooterId && sofortVerfuegbar.length > 0) {
        setSelectedShooterId(sofortVerfuegbar[0].id);
      }
      
      // Lade existierende Ergebnisse für dieses Team und diesen Durchgang
      const loadExistingScores = async () => {
        try {
          const currentSeason = allSeasons.find(s => s.id === selectedSeasonId);
          if (!currentSeason) return;
          
          // Verwende saison-spezifische Collection falls vorhanden
          let scoresQuery;
          try {
            const leagueData = availableLeaguesForSeason.find(l => l.id === selectedLeagueId);
            const seasonSpecificCollection = leagueData ? 
              getSeasonSpecificScoresCollection(currentSeason.competitionYear, leagueData.type) :
              SCORES_COLLECTION;
            
            scoresQuery = query(
              collection(db, seasonSpecificCollection),
              where("teamId", "==", selectedTeamId),
              where("durchgang", "==", parsedRound),
              where("competitionYear", "==", currentSeason.competitionYear)
            );
          } catch (error) {
            scoresQuery = query(
              collection(db, SCORES_COLLECTION),
              where("teamId", "==", selectedTeamId),
              where("durchgang", "==", parsedRound),
              where("competitionYear", "==", currentSeason.competitionYear)
            );
          }
          const scoresSnapshot = await getDocsRobust(scoresQuery);
          if (cancelled) return;
          const existingScores = scoresSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as ScoreEntry));
          setExistingScoresForTeamAndRound(existingScores);
          
          // Schützen-IDs mit bereits vorhandenen Ergebnissen
          const shooterIdsWithResults = new Set(existingScores.map(score => score.shooterId));
          
          // Schützen aus Zwischenliste hinzufügen
          pendingScores.forEach(ps => {
            if (ps.teamId === selectedTeamId && ps.durchgang === parsedRound) {
              shooterIdsWithResults.add(ps.shooterId);
            }
          });
          
          // Schützen mit gerade gespeicherten Ergebnissen hinzufügen
          justSavedScoreIdentifiers.forEach(js => {
            if (js.durchgang === parsedRound) {
              shooterIdsWithResults.add(js.shooterId);
            }
          });
          
          // Nur Schützen ohne Ergebnisse für Dropdown verfügbar machen
          const availableShooters = shootersOfSelectedTeam.filter(shooter => 
            !shooterIdsWithResults.has(shooter.id)
          );
          
          setAvailableShootersForDropdown(availableShooters);
          
          // Automatisch ersten verfügbaren Schützen auswählen (nur wenn keiner ausgewählt)
          if (!selectedShooterId && availableShooters.length > 0) {
            setSelectedShooterId(availableShooters[0].id);
          }
        } catch (error) {
          if (cancelled) return;
          logError('Error loading existing scores:', error);
          setAvailableShootersForDropdown(shootersOfSelectedTeam);
        }
      };
      
      loadExistingScores();
    } else {
      setAvailableShootersForDropdown(shootersOfSelectedTeam);
    }
    return () => { cancelled = true; };
  }, [selectedTeamId, selectedRound, shootersOfSelectedTeam, pendingScores, justSavedScoreIdentifiers, selectedSeasonId, allSeasons, editMode]);

  // Teams laden mit Filterung für vollständige Ergebnisse
  useEffect(() => {
    const selectedSeason = allSeasons.find(s => s.id === selectedSeasonId);
    // Schutz vor veralteten Antworten: Wechselt Liga/Durchgang/Zwischenliste
    // während noch geladen wird, darf die ältere (langsamere) Antwort die
    // neuere nicht überschreiben – sonst wäre die Mannschaftsliste unvollständig.
    let cancelled = false;
    if (selectedLeagueId && selectedSeason && !isLoadingLeagues) {
      setIsLoadingTeams(true);
      const fetchTeams = async () => {
        try {
          const teamsQuery = query(
            collection(db, TEAMS_COLLECTION),
            where("leagueId", "==", selectedLeagueId),
            where("competitionYear", "==", selectedSeason.competitionYear),
            orderBy("name", "asc")
          );
          
          const teamsSnapshot = await getDocsRobust(teamsQuery);
          let fetchedTeams = teamsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Team)).filter(t => t.id);
          if (cancelled) return;
          
          // Im Bearbeitungsmodus (Admin) alle Teams anzeigen
          if (editMode) {
            setAllTeamsInSelectedLeague(fetchedTeams);
            setIsLoadingTeams(false);
            return;
          }
          
          // Wenn kein Durchgang ausgewählt, alle Teams anzeigen
          if (!selectedRound) {
            setAllTeamsInSelectedLeague(fetchedTeams);
            setIsLoadingTeams(false);
            return;
          }
          
          const parsedRound = parseInt(selectedRound, 10);
          
          // Für jedes Team prüfen, ob alle Schützen bereits Ergebnisse haben
          const teamsWithFilterInfo = await Promise.all(fetchedTeams.map(async team => {
            const teamShooterIds = team.shooterIds || [];
            if (teamShooterIds.length === 0) return { team, allShootersHaveResults: false };
            
            const validShooterIds = teamShooterIds.filter(id => id && typeof id === 'string' && id.trim() !== "");
            if (validShooterIds.length === 0) return { team, allShootersHaveResults: false };
            
            // Schlägt die Ergebnis-Abfrage für EIN Team fehl (z. B. kurzer
            // Netzwerkfehler), bleibt die Mannschaft sichtbar, statt die ganze
            // Liste zu leeren. Zu viel anzeigen ist harmlos, zu wenig blockiert.
            try {
            // Ergebnisse für dieses Team und diesen Durchgang laden
            // Verwende saison-spezifische Collection falls vorhanden
            let scoresQuery;
            try {
              const leagueData = availableLeaguesForSeason.find(l => l.id === selectedLeagueId);
              const seasonSpecificCollection = leagueData ? 
                getSeasonSpecificScoresCollection(selectedSeason.competitionYear, leagueData.type) :
                SCORES_COLLECTION;
              
              scoresQuery = query(
                collection(db, seasonSpecificCollection),
                where("teamId", "==", team.id),
                where("durchgang", "==", parsedRound),
                where("competitionYear", "==", selectedSeason.competitionYear)
              );
            } catch (error) {
              scoresQuery = query(
                collection(db, SCORES_COLLECTION),
                where("teamId", "==", team.id),
                where("durchgang", "==", parsedRound),
                where("competitionYear", "==", selectedSeason.competitionYear)
              );
            }
            const scoresSnapshot = await getDocsRobust(scoresQuery);
            const existingScores = scoresSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as ScoreEntry));
            
            // Schützen-IDs mit existierenden Ergebnissen sammeln
            const shooterIdsWithResults = new Set(existingScores.map(score => score.shooterId));
            
            // Schützen mit Ergebnissen in der Zwischenliste hinzufügen
            pendingScores.forEach(ps => {
              if (ps.teamId === team.id && ps.durchgang === parsedRound) {
                shooterIdsWithResults.add(ps.shooterId);
              }
            });
            
            // Schützen mit gerade gespeicherten Ergebnissen hinzufügen
            justSavedScoreIdentifiers.forEach(js => {
              if (js.durchgang === parsedRound && validShooterIds.includes(js.shooterId)) {
                shooterIdsWithResults.add(js.shooterId);
              }
            });
            
            // Prüfen ob mindestens ein Schütze noch kein Ergebnis hat
            const hasAtLeastOneShooterWithoutResult = validShooterIds.some(id => !shooterIdsWithResults.has(id));
            
            return { team, allShootersHaveResults: !hasAtLeastOneShooterWithoutResult };
            } catch (teamError) {
              logError(`Ergebnis-Prüfung für Team ${team.id} fehlgeschlagen – Team bleibt sichtbar:`, teamError);
              return { team, allShootersHaveResults: false };
            }
          }));
          if (cancelled) return;
          
          // Teams anzeigen, bei denen mindestens ein Schütze noch kein Ergebnis hat
          const filteredTeams = teamsWithFilterInfo
            .filter(({ allShootersHaveResults }) => !allShootersHaveResults)
            .map(({ team }) => team);
          

          
          setAllTeamsInSelectedLeague(filteredTeams);
        } catch (error) {
          if (cancelled) return;
          logError("Error fetching teams:", error);
          toast({ title: "Fehler Teams laden", description: (error as Error).message, variant: "destructive" });
          setAllTeamsInSelectedLeague([]);
        } finally {
          if (!cancelled) setIsLoadingTeams(false);
        }
      };
      fetchTeams();
    } else {
      setAllTeamsInSelectedLeague([]);
    }
    return () => { cancelled = true; };
  }, [selectedLeagueId, selectedSeasonId, selectedRound, allSeasons, isLoadingLeagues, pendingScores, justSavedScoreIdentifiers, editMode, toast]);

  const handleOCRComplete = (ocrResults: OCRMatchResult[]) => {
    const currentSeason = allSeasons.find(s => s.id === selectedSeasonId);
    if (!currentSeason) return;

    const parsedRound = parseInt(selectedRound);
    const mehrSeiten = handzettelFiles.length > 1;
    const istLetzteSeite = ocrPageIndex >= handzettelFiles.length - 1;

    // Duplikat-Erkennung + Einfügen atomar in der State-Updater-Funktion, damit
    // beim Auslesen MEHRERER Seiten nacheinander auch die gerade (in dieser
    // Sitzung) hinzugefügten Schützen als Duplikat erkannt werden — der
    // pendingScores-State ist zwischen den Seiten noch nicht neu gerendert.
    let neuGezaehlt = 0;
    let duplikateGezaehlt = 0;
    setPendingScores(prev => {
      const filteredResults = ocrResults.filter(result => {
        const existsInDB = existingScoresForTeamAndRound.some(existing =>
          existing.shooterId === result.shooterId && existing.durchgang === parsedRound
        );
        const existsInPending = prev.some(pending =>
          pending.shooterId === result.shooterId && pending.durchgang === parsedRound
        );
        const existsInJustSaved = justSavedScoreIdentifiers.some(saved =>
          saved.shooterId === result.shooterId && saved.durchgang === parsedRound
        );
        return !existsInDB && !existsInPending && !existsInJustSaved;
      });

      neuGezaehlt = filteredResults.length;
      duplikateGezaehlt = ocrResults.length - filteredResults.length;

      const newPendingEntries = filteredResults.map(result => ({
        tempId: `ocr-${Date.now()}-${Math.random()}`,
        seasonId: selectedSeasonId,
        seasonName: currentSeason.name,
        leagueId: selectedLeagueId,
        leagueName: availableLeaguesForSeason.find(l => l.id === selectedLeagueId)?.name || '',
        leagueType: availableLeaguesForSeason.find(l => l.id === selectedLeagueId)?.type || 'KK',
        teamId: result.teamId,
        teamName: result.teamName,
        clubId: allTeamsInSelectedLeague.find(t => t.id === result.teamId)?.clubId || '',
        ...meldendeTeam(),
        shooterId: result.shooterId,
        shooterName: result.shooterName,
        shooterGender: 'unknown',
        durchgang: parsedRound,
        totalRinge: result.score,
        scoreInputType: (existingScoresForTeamAndRound.length > 0 ? 'post' : 'regular'),
        competitionYear: currentSeason.competitionYear,
        isOCRGenerated: true,
        ocrConfidence: result.confidence,
        ocrSource: result.ocrSource
      } as PendingScoreEntry));

      return [...prev, ...newPendingEntries];
    });

    const seitenHinweis = mehrSeiten ? ` (Seite ${ocrPageIndex + 1}/${handzettelFiles.length})` : '';

    // Toast-Feedback pro Seite
    if (neuGezaehlt > 0 && duplikateGezaehlt > 0) {
      toast({
        title: `🎯 ${neuGezaehlt} neue Ergebnisse erfasst!${seitenHinweis}`,
        description: `${duplikateGezaehlt} bereits erfasste Ergebnisse übersprungen. 📝 Perfekt für Nachträge auf bereits gescannten Handzetteln!`,
        className: "border-green-500 bg-green-50"
      });
    } else if (neuGezaehlt > 0) {
      toast({
        title: `🎯 ${neuGezaehlt} Ergebnisse automatisch erfasst!${seitenHinweis}`,
        description: "🤖 Google Gemini AI hat alle Werte erkannt. Namen sind zuverlässig - Ringzahlen bitte kurz prüfen!",
        className: "border-green-500 bg-green-50"
      });
    } else if (duplikateGezaehlt > 0) {
      toast({
        title: `ℹ️ Handzettel bereits vollständig erfasst${seitenHinweis}`,
        description: `Alle ${duplikateGezaehlt} Schützen haben bereits Ergebnisse für diesen Durchgang. 🚀 Einfach manuell fehlende Schützen nachtragen!`,
        className: "border-blue-500 bg-blue-50"
      });
    } else {
      toast({
        title: `ℹ️ Keine neuen Ergebnisse erkannt${seitenHinweis}`,
        description: "OCR war erfolgreich, aber keine neuen Schützen gefunden. Eventuell bereits alle erfasst oder Handzettel nicht erkannt.",
        className: "border-amber-500 bg-amber-50"
      });
    }

    // Nächste Seite auslesen oder abschließen.
    if (!istLetzteSeite) {
      setOcrPageIndex(prev => prev + 1);
    } else {
      setShowOCR(false);
      setOcrPageIndex(0);
    }
  };

  const handleOCRError = (error: string) => {
    const istLetzteSeite = ocrPageIndex >= handzettelFiles.length - 1;
    // Fehler auf einer Seite soll die übrigen Seiten nicht blockieren.
    if (!istLetzteSeite) {
      toast({ title: `OCR-Fehler auf Seite ${ocrPageIndex + 1}`, description: `${error}\n\nNächste Seite wird versucht.`, variant: "destructive" });
      setOcrPageIndex(prev => prev + 1);
    } else {
      setShowOCR(false);
      setOcrPageIndex(0);
      toast({ title: "OCR-Fehler", description: error, variant: "destructive" });
    }
  };

  const handleAddToList = () => {
    if (!user || !selectedShooterId || !selectedRound || !score || !selectedSeasonId || !selectedLeagueId || !selectedTeamId) {
      toast({ title: "Fehlende Eingabe", description: "Bitte alle Felder ausfüllen.", variant: "destructive" });
      return;
    }
    
    const scoreVal = parseInt(score);
    const season = allSeasons.find(s => s.id === selectedSeasonId);
    const league = availableLeaguesForSeason.find(l => l.id === selectedLeagueId);
    const team = allTeamsInSelectedLeague.find(t => t.id === selectedTeamId);
    const shooter = allShootersFromDB.find(sh => sh.id === selectedShooterId);

    if (!season || !league || !team || !shooter) {
      toast({ title: "Fehler", description: "Daten unvollständig.", variant: "destructive" });
      return;
    }

    const { maxRings: maxScore } = getLeagueShotConfig(league);
    if (isNaN(scoreVal) || scoreVal < 0 || scoreVal > maxScore) {
      toast({ title: "Ungültiges Ergebnis", description: `Ringzahl (0-${maxScore}).`, variant: "destructive" });
      return;
    }
    
    const parsedRound = parseInt(selectedRound, 10);
    if (isNaN(parsedRound) || parsedRound < 1 || parsedRound > anzahlDurchgaenge) {
      toast({ title: "Ungültiger Durchgang", description: `Diese Liga hat ${anzahlDurchgaenge} Durchgänge.`, variant: "destructive" });
      return;
    }
    
    // Duplikat-Prüfung
    const isDuplicate = 
      pendingScores.some(ps => ps.shooterId === selectedShooterId && ps.durchgang === parsedRound && ps.teamId === selectedTeamId) ||
      justSavedScoreIdentifiers.some(js => js.shooterId === selectedShooterId && js.durchgang === parsedRound) ||
      existingScoresForTeamAndRound.some(es => es.shooterId === selectedShooterId && es.durchgang === parsedRound);
    
    if (isDuplicate) {
      toast({ title: "Ergebnis existiert bereits", description: `${shooter.name} hat bereits ein Ergebnis für Durchgang ${parsedRound}.`, variant: "destructive" });
      return;
    }
    
    const newEntry = {
      tempId: Date.now().toString(),
      seasonId: selectedSeasonId,
      seasonName: season.name,
      leagueId: selectedLeagueId,
      leagueName: league.name,
      leagueType: league.type,
      teamId: selectedTeamId,
      teamName: team.name,
      clubId: team.clubId || '',
      ...meldendeTeam(),
      shooterId: selectedShooterId,
      shooterName: shooter.name,
      shooterGender: shooter.gender,
      durchgang: parsedRound,
      totalRinge: scoreVal,
      scoreInputType: resultType,
      competitionYear: season.competitionYear
    };
    
    setPendingScores(prev => [...prev, newEntry]);
    toast({ title: "Ergebnis hinzugefügt" });
    
    // UI-State komplett zurücksetzen
    setSelectedShooterId('');
    setScore('');
    
    // Force re-render der Schützen-Liste
    setTimeout(() => {
      setSelectedShooterId('');
    }, 100);
  };

  const handleRemoveFromList = (tempId: string) => {
    setPendingScores(prev => prev.filter(p => p.tempId !== tempId));
    toast({ title: "Eintrag entfernt", variant: "destructive" });
  };

  const handleSendHandzettelOnly = async () => {
    if (!user) { 
      toast({ title: "Fehler", description: "Benutzer nicht identifiziert.", variant: "destructive" }); 
      return; 
    }
    
    if (handzettelFiles.length === 0) { 
      toast({ title: "Keine Handzettel", description: "Bitte wählen Sie mindestens eine Datei aus.", variant: "destructive" }); 
      return; 
    }
    
    setIsSubmittingScores(true);
    
    try {
      const progressToast = createProgressToast({
        title: "📤 Handzettel werden versendet...",
        description: `${handzettelFiles.length} Datei(en) ohne Ergebnisse`,
      });
      
      progressToast.start();
      progressToast.updateProgress(10, "Dateien werden vorbereitet...");
      
      const uploadFormData = new FormData();
      
      const teamName = selectedTeamId ? 
        (allTeamsInSelectedLeague.find(t => t.id === selectedTeamId)?.name || 'Unbekannt') : 
        'Nicht ausgewählt';
      const leagueName = selectedLeagueId ? 
        (availableLeaguesForSeason.find(l => l.id === selectedLeagueId)?.name || 'Unbekannt') : 
        'Nicht ausgewählt';
      
      uploadFormData.append('subject', `📋 Handzettel ohne Ergebnisse: ${teamName} - DG ${selectedRound || 'unbekannt'}`);
      uploadFormData.append('message', `Handzettel ohne Ergebnisse eingegangen:\r\n\r\nMannschaft: ${teamName}\r\nLiga: ${leagueName}\r\nDurchgang: ${selectedRound || 'nicht ausgewählt'}\r\nAnzahl Seiten: ${handzettelFiles.length}\r\nZeitpunkt: ${new Date().toLocaleString('de-DE')}\r\n\r\nHinweis: Diese Handzettel wurden ohne digitale Ergebniserfassung versendet.\r\nDie Handzettel sind als Anhang beigefügt.`);
      
      const recipients = [{name: 'RWK-Leiter', email: 'rwk-leiter-ksve@gmx.de'}];
      logDebug('Recipients:', recipients);
      uploadFormData.append('recipients', JSON.stringify(recipients));
      
      progressToast.updateProgress(30, "Dateien werden angehängt...");
      
      handzettelFiles.forEach((file, index) => {
        uploadFormData.append(`attachment-${index}`, file);
      });
      
      progressToast.updateProgress(60, "E-Mail wird versendet...");
      
      const { getAuth } = await import('firebase/auth');
      const auth = getAuth();
      let authHeaders = {};
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken();
        authHeaders = { 'Authorization': `Bearer ${token}` };
      }
      
      const uploadResponse = await fetch('/api/send-email', {
        method: 'POST',
        headers: authHeaders,
        body: uploadFormData
      });
      
      const responseData = await uploadResponse.json();
      logDebug('Email API Response:', responseData);
      logDebug('Email Status:', uploadResponse.status);
      
      if (uploadResponse.ok && responseData.success) {
        progressToast.updateProgress(100, "Handzettel erfolgreich versendet!");
        toast({ 
          title: "✅ Handzettel versendet!", 
          description: `${handzettelFiles.length} Handzettel-Seite(n) per E-Mail an RWK-Leiter gesendet.`,
          className: "border-green-500 bg-green-50"
        });
        
        setHandzettelFiles([]);
        setAttachOnly(false);
      } else {
        throw new Error(responseData.message || 'Versand fehlgeschlagen');
      }
    } catch (error) {
      logError('Handzettel-Versand Fehler:', error);
      toast({ 
        title: "❌ Versand fehlgeschlagen", 
        description: `Handzettel-E-Mail konnte nicht versendet werden: ${error instanceof Error ? error.message : String(error)}`,
        variant: "destructive",
        duration: 10000
      });
    } finally {
      setIsSubmittingScores(false);
    }
  };

  /**
   * Prüft die zu speichernden Ergebnisse VOR dem Schreiben:
   *  - Harte Fehler (unmögliche Ringzahl für die Disziplin, negativ oder über
   *    dem Maximum) blockieren das Speichern komplett.
   *  - Weiche Warnungen (ein späterer Durchgang wird erfasst, obwohl frühere
   *    Durchgänge desselben Schützen weder in der Datenbank noch in der
   *    Zwischenliste existieren) werden dem Nutzer zur Bestätigung vorgelegt.
   * Rückgabe: true = weiter speichern, false = abbrechen.
   */
  const validatePendingScoresBeforeSave = async (): Promise<boolean> => {
    // 1) Harte Prüfung: unmögliche Ringzahlen
    const harteFehler: string[] = [];
    for (const entry of pendingScores) {
      const entryLeague = availableLeaguesForSeason.find(l => l.id === entry.leagueId);
      const { maxRings: maxScore } = getLeagueShotConfig(entryLeague ?? { type: entry.leagueType });
      const ringe = entry.totalRinge;
      if (typeof ringe !== 'number' || isNaN(ringe) || ringe < 0 || ringe > maxScore) {
        harteFehler.push(`${entry.shooterName} (${entry.teamName}, DG ${entry.durchgang}): ${ringe} Ringe – erlaubt sind 0–${maxScore}`);
      }
    }
    if (harteFehler.length > 0) {
      toast({
        title: "❌ Unmögliche Ringzahl – nicht gespeichert",
        description: harteFehler.slice(0, 3).join('\n') + (harteFehler.length > 3 ? `\n… und ${harteFehler.length - 3} weitere` : ''),
        variant: "destructive",
        duration: 8000,
      });
      return false;
    }

    // 2) Weiche Prüfung: Durchgang-Lücken. Für jeden zu speichernden Schützen
    //    prüfen, ob alle Durchgänge < seinem Durchgang irgendwo (DB oder Pending)
    //    vorhanden sind. Fehlt ein früherer Durchgang, ist das oft ein Tippfehler
    //    beim Durchgang – aber Nachschießen ist legitim, daher nur warnen.
    try {
      // Betroffene (Schütze, Collection) sammeln, um die DB gezielt abzufragen.
      const scoresByCollection = new Map<string, Set<string>>(); // collection -> shooterIds
      for (const entry of pendingScores) {
        let collectionName = SCORES_COLLECTION;
        try {
          collectionName = getSeasonSpecificScoresCollection(entry.competitionYear, entry.leagueType);
        } catch { /* Standard-Collection */ }
        if (!scoresByCollection.has(collectionName)) scoresByCollection.set(collectionName, new Set());
        scoresByCollection.get(collectionName)!.add(entry.shooterId);
      }

      // Vorhandene Durchgänge je Schütze aus der DB laden.
      const vorhandeneDurchgaenge = new Map<string, Set<number>>(); // shooterId -> rounds
      for (const [collectionName, shooterIdSet] of scoresByCollection.entries()) {
        const shooterIds = Array.from(shooterIdSet);
        for (let i = 0; i < shooterIds.length; i += 30) {
          const chunk = shooterIds.slice(i, i + 30);
          const snap = await getDocsRobust(query(collection(db, collectionName), where('shooterId', 'in', chunk)));
          snap.docs.forEach(d => {
            const data = d.data() as any;
            if (typeof data.durchgang === 'number') {
              if (!vorhandeneDurchgaenge.has(data.shooterId)) vorhandeneDurchgaenge.set(data.shooterId, new Set());
              vorhandeneDurchgaenge.get(data.shooterId)!.add(data.durchgang);
            }
          });
        }
      }
      // Pending-Durchgänge dazunehmen (werden gleich mitgespeichert).
      for (const entry of pendingScores) {
        if (!vorhandeneDurchgaenge.has(entry.shooterId)) vorhandeneDurchgaenge.set(entry.shooterId, new Set());
        vorhandeneDurchgaenge.get(entry.shooterId)!.add(entry.durchgang);
      }

      const luecken: string[] = [];
      for (const entry of pendingScores) {
        const runden = vorhandeneDurchgaenge.get(entry.shooterId) || new Set<number>();
        const fehlend: number[] = [];
        for (let dg = 1; dg < entry.durchgang; dg++) {
          if (!runden.has(dg)) fehlend.push(dg);
        }
        if (fehlend.length > 0) {
          luecken.push(`${entry.shooterName} (DG ${entry.durchgang}): DG ${fehlend.join(', ')} fehlt`);
        }
      }

      if (luecken.length > 0) {
        const meldung =
          '⚠️ Bei folgenden Schützen fehlen frühere Durchgänge:\n\n' +
          luecken.slice(0, 8).join('\n') +
          (luecken.length > 8 ? `\n… und ${luecken.length - 8} weitere` : '') +
          '\n\nDas ist bei Nachschießen normal. War der Durchgang aber falsch gewählt, jetzt abbrechen und korrigieren.\n\nTrotzdem speichern?';
        // window.confirm funktioniert zuverlässig auch im WebView der App.
        const weiter = typeof window !== 'undefined' ? window.confirm(meldung) : true;
        if (!weiter) return false;
      }
    } catch (error) {
      // Die Lücken-Prüfung ist ein Komfort-Check. Schlägt die Abfrage fehl,
      // blockieren wir das Speichern NICHT (harte Prüfung lief bereits durch).
      logWarn('Durchgang-Lücken-Prüfung fehlgeschlagen:', error instanceof Error ? error.message : String(error));
    }

    return true;
  };

  const handleFinalSave = async () => {
    if (!user || pendingScores.length === 0) {
      toast({ title: "Keine Ergebnisse", variant: "destructive" });
      return;
    }

    // Doppeltipp-Sperre: sofort setzen, noch vor der (evtl. langen) Vorprüfung
    if (speichertGeradeRef.current) return;
    speichertGeradeRef.current = true;
    setIsSubmittingScores(true);

    // Vorab-Validierung: unmögliche Ringzahlen blockieren, Durchgang-Lücken
    // werden dem Nutzer zur Bestätigung vorgelegt.
    let darfSpeichern = false;
    try {
      darfSpeichern = await validatePendingScoresBeforeSave();
    } catch (error) {
      logError('Vorprüfung fehlgeschlagen:', error);
      toast({ title: "Vorprüfung nicht möglich", description: `${(error as Error).message}. Es wurde nichts gespeichert, bitte erneut versuchen.`, variant: "destructive" });
    }
    if (!darfSpeichern) {
      speichertGeradeRef.current = false;
      setIsSubmittingScores(false);
      return;
    }
    
    try {
      const batch = writeBatch(db);
      
      for (const entry of pendingScores) {
        const { tempId, ...dataToSave } = entry;
        
        // Bestimme die richtige Collection basierend auf Jahr und Disziplin
        let collectionName = SCORES_COLLECTION;
        try {
          const seasonSpecificCollection = getSeasonSpecificScoresCollection(entry.competitionYear, entry.leagueType);
          collectionName = seasonSpecificCollection;
          logDebug(`🔍 Shared Results: Verwende ${collectionName}`);
        } catch (error) {
          logDebug(`⚠️ Shared Results: Verwende Standard-Collection`);
        }
        
        const scoreDocRef = doc(collection(db, collectionName));
        batch.set(scoreDocRef, {
          ...dataToSave,
          enteredByUserId: user.uid,
          enteredByUserName: user.displayName || user.email || "Unbekannt",
          entryTimestamp: serverTimestamp()
        });
        
        // Schützen-Eintrag NUR erstellen wenn nicht vorhanden - gender niemals überschreiben!
        const shooterDocRef = doc(db, SHOOTERS_COLLECTION, entry.shooterId);
        const shooterSnap = await getDoc(shooterDocRef);
        if (!shooterSnap.exists()) {
          const shooterData: any = {
            name: entry.shooterName,
            gender: entry.shooterGender || 'unknown',
            createdAt: serverTimestamp(),
            createdBy: 'auto-from-scores'
          };
          
          const nameParts = entry.shooterName.split(' ');
          if (nameParts.length >= 2) {
            shooterData.firstName = nameParts[0];
            shooterData.lastName = nameParts.slice(1).join(' ');
          }
          
          // merge: Ein vorhandener Schütze wird nie überschrieben, auch wenn getDoc (Cache) ihn nicht fand
          batch.set(shooterDocRef, shooterData, { merge: true });
        }
      }
      
      await batch.commit();
      // Das Speichern ist geschafft: Seite sofort freigeben. Alles Weitere (E-Mail, Liga-Update, Handzettel,
      // Protokoll, Neuladen) läuft im Hintergrund und darf die Eingabe nicht blockieren. Hängt auf dem
      // iPhone eine dieser Anfragen, blieb die Seite sonst im Zustand "Speichern" stehen, bis die App neu gestartet wurde.
      const gespeichert = [...pendingScores];
      const handzettelKopie = [...handzettelFiles];
      setJustSavedScoreIdentifiers(prev => [
        ...prev,
        ...gespeichert.map(e => ({ shooterId: e.shooterId, durchgang: e.durchgang })),
      ]);
      setPendingScores([]);
      setHandzettelFiles([]);
      setIsSubmittingScores(false);
      toast({
        title: "✅ Ergebnisse gespeichert!",
        description: `${gespeichert.length} Ergebnisse erfolgreich übertragen.`,
        className: "border-green-500 bg-green-50"
      });

      void (async () => {
        try {
      
      // League Updates für "Letzte Ergebnis-Updates" auf der Startseite
      for (const entry of gespeichert) {
        if (entry.leagueId && entry.leagueName && entry.leagueType && entry.competitionYear !== undefined) {
          try {
            const today = new Date();
            const startOfDay = Timestamp.fromDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
            const endOfDay = Timestamp.fromDate(new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999));
            
            const q = query(collection(db, LEAGUE_UPDATES_COLLECTION),
              where("leagueId", "==", entry.leagueId),
              where("competitionYear", "==", entry.competitionYear),
              where("timestamp", ">=", startOfDay),
              where("timestamp", "<=", endOfDay)
            );
            
            const existingUpdatesSnapshot = await getDocsRobust(q);
            if (!existingUpdatesSnapshot.empty) {
              const { updateDoc } = await import('firebase/firestore');
              await updateDoc(existingUpdatesSnapshot.docs[0].ref, { timestamp: serverTimestamp() });
            } else {
              const { addDoc } = await import('firebase/firestore');
              const leagueUpdateData = {
                leagueId: entry.leagueId,
                leagueName: entry.leagueName,
                leagueType: entry.leagueType,
                competitionYear: entry.competitionYear,
                timestamp: serverTimestamp(),
                action: 'results_added'
              };
              await addDoc(collection(db, LEAGUE_UPDATES_COLLECTION), leagueUpdateData);
            }
            
            // E-Mail-Benachrichtigung - FIX für korrekte Mannschaftsnamen
            try {
              const { getAuth } = await import('firebase/auth');
              const auth = getAuth();
              let authHeaders = {};
              if (auth.currentUser) {
                const token = await auth.currentUser.getIdToken();
                authHeaders = { 'Authorization': `Bearer ${token}` };
              }
              
              const userName = user?.displayName || user?.email || 'Unbekannter Benutzer';
              const teamName = entry.teamName; // Verwende teamName aus entry (ist korrekt)
              const leagueName = entry.leagueName; // Verwende leagueName aus entry (ist korrekt)
              
              // Erstelle detaillierte Ergebnis-Liste
              const resultDetails = gespeichert
                .filter(p => p.durchgang === entry.durchgang)
                .map(result => `• ${result.shooterName}: ${result.totalRinge} Ringe`)
                .join('\r\n');
              
              const emailFormData = new FormData();
              emailFormData.append('subject', 'Neue Ergebnisse eingegangen');
              emailFormData.append('message', `Neue Ergebnisse eingegangen:\r\n\r\nMannschaft: ${teamName}\r\nLiga: ${leagueName}\r\nDurchgang: ${entry.durchgang}\r\nAnzahl Ergebnisse: ${gespeichert.filter(p => p.durchgang === entry.durchgang).length}\r\nZeitpunkt: ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}\r\n\r\n📊 Ergebnis-Details:\r\n${resultDetails}\r\n\r\nEingegeben von: ${userName}\r\n\r\nDie Ergebnisse wurden digital erfasst und sind sofort in den RWK-Tabellen verfügbar.`);
              // Mail an Admin UND an den Eintragenden senden
              const recipients = [{name: 'RWK-Leiter', email: 'rwk-leiter-ksve@gmx.de'}];
              if (user?.email && user.email !== 'admin@rwk-einbeck.de') {
                recipients.push({name: userName, email: user.email});
              }
              emailFormData.append('recipients', JSON.stringify(recipients));
              
              const emailResponse = await fetch('/api/send-email', {
                method: 'POST',
                headers: authHeaders,
                body: emailFormData,
                signal: AbortSignal.timeout(20000)
              });
              
              if (!emailResponse.ok) {
                const errorText = await emailResponse.text();
                logWarn('E-Mail-Benachrichtigung fehlgeschlagen:', errorText);
              } else {
                logInfo(`E-Mail-Benachrichtigung gesendet: ${teamName} - DG ${entry.durchgang}`);
              }
            } catch (emailError) {
              logError('E-Mail-Benachrichtigung Fehler:', emailError);
            }
          } catch (updateError) {
            logWarn('League update failed:', updateError instanceof Error ? updateError.message : String(updateError));
            // Fehler ignorieren - Hauptfunktion funktioniert trotzdem
          }
          break; // Nur einmal pro Liga senden
        }
      }
      
      // Handzettel-Upload wenn vorhanden
      if (handzettelKopie.length > 0) {
        const progressToast = createProgressToast({
          title: "📤 Handzettel werden hochgeladen...",
          description: `${handzettelKopie.length} Datei(en) werden verarbeitet`,
        });
        
        try {
          progressToast.start();
          progressToast.updateProgress(10, "Dateien werden vorbereitet...");
          
          const uploadFormData = new FormData();
          
          const teamName = allTeamsInSelectedLeague.find(t => t.id === selectedTeamId)?.name || 'Unbekannt';
          const leagueName = availableLeaguesForSeason.find(l => l.id === selectedLeagueId)?.name || 'Unbekannt';
          
          uploadFormData.append('subject', `📋 Handzettel-Beleg: ${teamName} - Durchgang ${selectedRound}`);
          uploadFormData.append('message', `Handzettel-Beleg eingegangen:\r\n\r\nMannschaft: ${teamName}\r\nLiga: ${leagueName}\r\nDurchgang: ${selectedRound}\r\nAnzahl Seiten: ${handzettelKopie.length}\r\nZeitpunkt: ${new Date().toLocaleString('de-DE')}\r\n\r\nDie Handzettel sind als Anhang beigefügt.`);
          uploadFormData.append('recipients', JSON.stringify([{name: 'RWK-Leiter', email: 'rwk-leiter-ksve@gmx.de'}]));
          
          progressToast.updateProgress(30, "Dateien werden angehängt...");
          
          handzettelKopie.forEach((file, index) => {
            uploadFormData.append(`attachment-${index}`, file);
          });
          
          progressToast.updateProgress(60, "E-Mail wird versendet...");
          
          const { getAuth } = await import('firebase/auth');
          const auth = getAuth();
          let authHeaders = {};
          if (auth.currentUser) {
            const token = await auth.currentUser.getIdToken();
            authHeaders = { 'Authorization': `Bearer ${token}` };
          }
          
          const uploadResponse = await fetch('/api/send-email', {
            method: 'POST',
            headers: authHeaders,
            body: uploadFormData,
            signal: AbortSignal.timeout(60000)
          });
          
          const responseData = await uploadResponse.json();
          logDebug('Handzettel E-Mail Response:', responseData);
          logDebug('Handzettel Status:', uploadResponse.status);
          logDebug('E-Mail API Response:', responseData);
          logDebug('E-Mail Status:', uploadResponse.status);
          logDebug('Auth Headers:', Object.keys(authHeaders));
          
          if (uploadResponse.ok && responseData.success) {
            progressToast.updateProgress(100, "Upload erfolgreich abgeschlossen!");
            toast({ 
              title: "✅ Ergebnisse und Handzettel gesendet!", 
              description: `${gespeichert.length} Ergebnisse gespeichert + ${handzettelKopie.length} Handzettel-Seite(n) per E-Mail an RWK-Leiter gesendet.`,
              className: "border-green-500 bg-green-50"
            });
          } else {
            throw new Error(responseData.message || 'Upload fehlgeschlagen');
          }
        } catch (error) {
          logError('Handzettel-Upload Fehler:', error);
          toast({ 
            title: "✅ Ergebnisse gespeichert", 
            description: `Handzettel-E-Mail fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}. Ergebnisse sind aber gesichert.`,
            className: "border-green-500 bg-green-50",
            duration: 10000
          });
        }
      }
      
      // Audit-Logs für alle gespeicherten Ergebnisse erstellen
      for (const entry of gespeichert) {
        try {
          const { auditLogService } = await import('@/lib/services/audit-service');
          await auditLogService.logAction(
            'create',
            'score',
            `${entry.shooterId}-${entry.durchgang}`,
            {
              description: `Ergebnis erfasst: ${entry.shooterName} - ${entry.totalRinge} Ringe (DG ${entry.durchgang})`,
              after: {
                shooterName: entry.shooterName,
                teamName: entry.teamName,
                durchgang: entry.durchgang,
                totalRinge: entry.totalRinge,
                scoreInputType: entry.scoreInputType
              }
            },
            {
              leagueId: entry.leagueId,
              leagueName: entry.leagueName,
              teamId: entry.teamId,
              teamName: entry.teamName,
              shooterId: entry.shooterId,
              shooterName: entry.shooterName
            },
            {
              userId: user.uid,
              userName: user.displayName || user.email || "Unbekannt"
            }
          );
        } catch (auditError) {
          logWarn('Audit log failed:', auditError instanceof Error ? auditError.message : String(auditError));
          // Audit-Fehler nicht an Benutzer weiterleiten
        }
      }
      
      // Teams neu laden um vollständig erfasste Teams zu entfernen
      if (selectedLeagueId && selectedSeasonId) {
        const selectedSeason = allSeasons.find(s => s.id === selectedSeasonId);
        if (selectedSeason) {
          try {
            const teamsQuery = query(
              collection(db, TEAMS_COLLECTION),
              where("leagueId", "==", selectedLeagueId),
              where("competitionYear", "==", selectedSeason.competitionYear),
              orderBy("name", "asc")
            );
            const teamsSnapshot = await getDocsRobust(teamsQuery);
            const refreshedTeams = teamsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Team)).filter(t => t.id);
            // Nur übernehmen, wenn der Nutzer inzwischen nicht Saison oder Liga gewechselt hat
            if (auswahlRef.current.leagueId === selectedLeagueId && auswahlRef.current.seasonId === selectedSeasonId) {
              setAllTeamsInSelectedLeague(refreshedTeams);
            }
          } catch (error) {
            logWarn('Team refresh failed:', error instanceof Error ? error.message : String(error));
          }
        }
      }
        } catch (hintergrundFehler) {
          logWarn('Nacharbeiten nach dem Speichern fehlgeschlagen:', hintergrundFehler instanceof Error ? hintergrundFehler.message : String(hintergrundFehler));
        }
      })();
    } catch (error) {
      logError("Error saving scores:", error);
      toast({ title: "Fehler beim Speichern", description: `${(error as Error).message}. Die Ergebnisse stehen weiter in der Liste.`, variant: "destructive" });
    } finally {
      speichertGeradeRef.current = false;
      setIsSubmittingScores(false);
    }
  };

  if (isLoadingMasterData) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="flex items-center"><Loader className="h-12 w-12 animate-spin text-primary mr-3" /><p>Lade Grunddaten...</p></div>
        <p className="mt-3 max-w-sm text-sm text-muted-foreground">
          Schützen, Saisons und Ligen werden geladen. Bei langsamer Verbindung kann das etwas dauern, die Seite versucht es automatisch mehrmals.
        </p>
      </div>
    );
  }

  if (masterDataFehler) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-lg border border-destructive p-6">
        <p className="text-lg font-semibold text-destructive">Die Grunddaten konnten nicht geladen werden</p>
        <p className="text-sm">
          Bitte prüfe deine Internetverbindung und versuche es erneut. Es wurde noch nichts gespeichert oder verändert.
        </p>
        <Button onClick={() => fetchMasterData()} className="w-full sm:w-auto">Erneut laden</Button>
      </div>
    );
  }

  if (availableRunningSeasons.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-semibold text-primary">Ergebniserfassung</h1>
          <Link href={dashboardHref}>
            <Button variant="outline" size="sm">Zurück zum Dashboard</Button>
          </Link>
        </div>
        <Card className="shadow-md border-amber-500">
          <CardHeader><CardTitle className="text-amber-600 flex items-center"><AlertCircle className="mr-2 h-5 w-5" />Keine laufenden Saisons</CardTitle></CardHeader>
          <CardContent><p>Aktuell sind keine Saisons mit Status "Laufend" für die Ergebniserfassung verfügbar.</p></CardContent>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="px-2 md:px-4 space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center">
          <BackButton className="mr-2" fallbackHref={backHref} />
          <h1 className="text-xl md:text-2xl font-semibold text-primary">
            Ergebniserfassung
            {userRole !== 'admin' && (
              <span className="text-sm text-muted-foreground ml-2">
                ({userRole === 'sportleiter' ? 'Sportleiter' : 'Mannschaftsführer'})
              </span>
            )}
          </h1>
        </div>
        <Link href={dashboardHref}>
          <Button variant="outline" size="sm">Zurück zum Dashboard</Button>
        </Link>
      </div>
      
      <Card className="shadow-md border-blue-200 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 dark:border-blue-700 w-full max-w-full overflow-hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-blue-800 dark:text-blue-200">
            <Camera className="h-5 w-5" />
            📸 Handzettel fotografieren
          </CardTitle>
          <CardDescription className="text-blue-700 dark:text-blue-300">
            🤖 Google Gemini AI - Handzettel werden jetzt noch genauer erkannt - einfach fotografieren, abschicken und fertig!
          </CardDescription>
        </CardHeader>
        <CardContent className="min-w-0">
          <div className="space-y-4 w-full max-w-full">
            {!selectedLeagueId || !selectedRound ? (
              <div className="p-4 border-2 border-dashed border-amber-300 rounded-lg bg-amber-50 dark:bg-amber-900/20 dark:border-amber-600">
                <div className="text-center space-y-2">
                  <Camera className="h-8 w-8 text-amber-600 dark:text-amber-400 mx-auto" />
                  <p className="text-sm font-medium text-amber-800 dark:text-amber-100">📋 Zuerst Liga und Durchgang auswählen!</p>
                  <p className="text-xs text-amber-700 dark:text-amber-200">Dann erscheint hier die Kamera-Funktion - einfach fotografieren, abschicken und fertig!</p>
                </div>
              </div>
            ) : allTeamsInSelectedLeague.length === 0 && !editMode ? (
              <div className="p-4 border-2 border-dashed border-blue-300 rounded-lg bg-blue-50 dark:bg-blue-900/20 dark:border-blue-600">
                <div className="text-center space-y-2">
                  <CheckCircle className="h-8 w-8 text-blue-600 dark:text-blue-400 mx-auto" />
                  <p className="text-sm font-medium text-blue-800 dark:text-blue-100">✅ Durchgang bereits vollständig erfasst!</p>
                  <p className="text-xs text-blue-700 dark:text-blue-200">Alle Teams haben bereits Ergebnisse für Durchgang {selectedRound}. {userRole === 'admin' ? 'Wählen Sie einen anderen Durchgang oder aktivieren Sie den Bearbeitungsmodus.' : 'Wählen Sie einen anderen Durchgang.'}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 border rounded-lg bg-green-50 border-green-200">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium text-green-800 dark:text-green-200">📸 Handzettel fotografieren!</span>
                  </div>
                  <p className="text-xs text-green-700 dark:text-green-300 mb-3 truncate">
                    Liga: <strong>{availableLeaguesForSeason.find(l => l.id === selectedLeagueId)?.name}</strong> | 
                    DG: <strong>{selectedRound}</strong> | OCR auto
                  </p>
                  
                  <div className="space-y-3">
                    <div className="p-4 border-2 border-green-400 rounded-lg bg-green-50">
                      <div className="flex items-center space-x-3">
                        <Checkbox 
                          id="use-ocr" 
                          checked={!attachOnly} 
                          onCheckedChange={(checked) => setAttachOnly(!checked)}
                          className="h-5 w-5 border-2 border-green-600"
                        />
                        <Label htmlFor="use-ocr" className="text-sm font-medium text-green-900 dark:text-green-100 cursor-pointer">
                          🤖 Google Gemini AI Erkennung
                        </Label>
                      </div>
                      <p className="text-xs text-green-800 dark:text-green-200 mt-2 ml-8">
                        ✨ Gemini erkennt Handzettel sehr zuverlässig! Trotzdem kurz kontrollieren. Deaktivieren = nur Handzettel versenden.
                      </p>
                    </div>
                    
                    <div className="space-y-4">
                      {/* Kamera-Button für Mobile */}
                      <div className="block md:hidden">
                        <div className="p-4 border-2 border-green-300 rounded-lg bg-green-50">
                          <h4 className="text-sm font-medium text-green-800 mb-3 text-center">📸 Kamera verwenden</h4>
                          <div className="relative">
                            <Input 
                              type="file" 
                              accept="image/*" 
                              capture="environment"
                              multiple
                              onChange={async (e) => {
                                if (e.target.files && e.target.files.length > 0) {
                                  const files = Array.from(e.target.files);
                                  setHandzettelFiles(files);
                                  setOcrPageIndex(0);
                                  toast({
                                    title: "📸 Foto aufgenommen",
                                    description: `${files.length} Foto(s) bereit. ${!attachOnly ? 'Klicke "🤖 Erkennung starten" um automatisch auszulesen.' : 'Wird ohne OCR versendet.'}`,
                                    className: "border-blue-500 bg-blue-50"
                                  });
                                }
                              }}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                            />
                            <div className="min-h-[80px] flex flex-col items-center justify-center border-2 border-dashed border-green-400 rounded-lg bg-white hover:border-green-500 hover:bg-green-50 transition-all duration-200 px-4 py-6">
                              <span className="text-green-700 font-semibold text-base mb-1">📸 Kamera öffnen</span>
                              <span className="text-green-600 text-sm text-center">Tippen zum Fotografieren</span>
                            </div>
                          </div>
                          <p className="text-xs text-center text-green-700 mt-3">Direkt fotografieren</p>
                        </div>
                      </div>
                      
                      {/* Galerie/Datei-Auswahl für Mobile und Desktop */}
                      <div>
                        <div className="p-4 border-2 border-blue-300 rounded-lg bg-blue-50">
                          <h4 className="text-sm font-medium text-blue-800 mb-3 text-center">📁 Galerie/Dateien verwenden</h4>
                          <div className="relative">
                            <Input 
                              type="file" 
                              accept="image/*" 
                              multiple
                              onChange={async (e) => {
                                if (e.target.files && e.target.files.length > 0) {
                                  const files = Array.from(e.target.files);
                                  setHandzettelFiles(files);
                                  setOcrPageIndex(0);
                                  toast({
                                    title: "📎 Handzettel ausgewählt",
                                    description: `${files.length} Datei(en) aus Galerie/Dateien. ${!attachOnly ? 'Klicke "🤖 Erkennung starten" um automatisch auszulesen.' : 'Wird ohne OCR versendet.'}`,
                                    className: "border-blue-500 bg-blue-50"
                                  });
                                }
                              }}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                            />
                            <div className="min-h-[80px] flex flex-col items-center justify-center border-2 border-dashed border-blue-400 rounded-lg bg-white hover:border-blue-500 hover:bg-blue-50 transition-all duration-200 px-4 py-6">
                              <span className="text-blue-700 font-semibold text-base mb-1">📁 Dateien auswählen</span>
                              <span className="text-blue-600 text-sm text-center">Tippen zum Auswählen</span>
                            </div>
                          </div>
                          <p className="text-xs text-center text-blue-700 mt-3">Aus Galerie oder WhatsApp wählen</p>
                        </div>
                      </div>
                    </div>
                    
                    {handzettelFiles.length > 0 && !attachOnly && (
                      <div className="mt-3">
                        {!showOCR && (
                          <Button
                            onClick={() => { setOcrPageIndex(0); setShowOCR(true); }}
                            className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
                            size="lg"
                          >
                            <Zap className="mr-2 h-5 w-5" />
                            🤖 Erkennung starten{handzettelFiles.length > 1 ? ` (${handzettelFiles.length} Seiten)` : ''}
                          </Button>
                        )}
                      </div>
                    )}
                    
                    {handzettelFiles.length > 0 && attachOnly && (
                      <div className="flex gap-2 flex-wrap">
                        <Button
                          type="button"
                          variant="default"
                          size="sm"
                          onClick={handleSendHandzettelOnly}
                          disabled={isSubmittingScores}
                          className="text-xs bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          {isSubmittingScores ? (
                            <><Loader className="mr-1 h-3 w-3 animate-spin" />Sende...</>
                          ) : (
                            <>📤 Handzettel abschicken</>
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setHandzettelFiles([]);
                            setAttachOnly(false);
                          }}
                          className="text-xs text-red-600"
                          disabled={isSubmittingScores}
                        >
                          ❌ Entfernen
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
                
                {showOCR && handzettelFiles.length > 0 && !attachOnly && handzettelFiles[ocrPageIndex] && (
                  <div data-ocr-component className="w-full max-w-full overflow-hidden">
                    {handzettelFiles.length > 1 && (
                      <p className="text-sm text-muted-foreground mb-2">
                        📄 Lese Seite {ocrPageIndex + 1} von {handzettelFiles.length} aus…
                      </p>
                    )}
                    <HandzettelOCR
                      key={handzettelFiles[ocrPageIndex]?.name || ocrPageIndex}
                      imageFile={handzettelFiles[ocrPageIndex]}
                      availableTeams={allTeamsInSelectedLeague}
                      selectedLeagueId={selectedLeagueId}
                      selectedRound={selectedRound}
                      onOCRComplete={handleOCRComplete}
                      onError={handleOCRError}
                      autoStart={true}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-md">
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>📝 {editMode ? 'Ergebnis bearbeiten/hinzufügen' : 'Einzelergebnis manuell hinzufügen'}</CardTitle>
              <CardDescription>{editMode ? 'Bearbeitungsmodus: Alle Teams und Schützen werden angezeigt' : 'Für zweite Handzettel oder falls OCR nicht funktioniert - klassische Eingabe'}</CardDescription>
            </div>
            {userRole === 'admin' && (
              <Button
                variant={editMode ? "default" : "outline"}
                size="sm"
                onClick={() => setEditMode(!editMode)}
                className="flex items-center gap-2"
              >
                {editMode ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                {editMode ? 'Bearbeiten AN' : 'Bearbeiten AUS'}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            <div className="space-y-2">
              <Label htmlFor="season">Saison (nur laufende)</Label>
              <NativeSelect
                value={selectedSeasonId}
                onValueChange={setSelectedSeasonId}
                disabled={availableRunningSeasons.length === 0}
                placeholder={availableRunningSeasons.length === 0 ? "Keine Saisons" : "Saison wählen"}
                options={availableRunningSeasons.filter(s => s.id).map(s => ({ value: s.id, label: s.name }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="league">Liga</Label>
              <NativeSelect
                value={selectedLeagueId}
                onValueChange={setSelectedLeagueId}
                disabled={!selectedSeasonId || isLoadingLeagues || availableLeaguesForSeason.length === 0}
                placeholder={isLoadingLeagues ? "Lade Ligen..." : (availableLeaguesForSeason.length === 0 && selectedSeasonId ? "Keine Ligen für Saison" : "Liga wählen")}
                options={availableLeaguesForSeason.filter(l => l.id).map(l => ({ value: l.id, label: l.name }))}
              />
              {selectedSeasonId && !isLoadingLeagues && availableLeaguesForSeason.length === 0 && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {userRole === 'admin'
                    ? 'In dieser Saison sind noch keine Ligen angelegt.'
                    : 'Ihr Verein hat in dieser Saison keine gemeldete Mannschaft. Bitte zuerst über die Mannschaftsverwaltung melden oder eine andere Saison wählen.'}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="round">Durchgang</Label>
              <NativeSelect
                value={selectedRound}
                onValueChange={setSelectedRound}
                disabled={!selectedLeagueId}
                placeholder="Durchgang wählen"
                options={[...Array(anzahlDurchgaenge)].map((_, i) => ({ value: (i + 1).toString(), label: `Durchgang ${i + 1}` }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="team">Mannschaft</Label>
              <NativeSelect
                value={selectedTeamId}
                onValueChange={setSelectedTeamId}
                disabled={!selectedLeagueId || isLoadingTeams || allTeamsInSelectedLeague.length === 0}
                placeholder={isLoadingTeams ? "Lade Teams..." : (allTeamsInSelectedLeague.length === 0 ? "Keine Teams" : "Mannschaft wählen")}
                options={allTeamsInSelectedLeague.filter(t => t.id).map(t => ({ value: t.id, label: t.name }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="shooter">Schütze</Label>
              <NativeSelect
                value={selectedShooterId}
                onValueChange={setSelectedShooterId}
                disabled={!selectedTeamId || isLoadingShooters || availableShootersForDropdown.length === 0}
                placeholder={isLoadingShooters ? "Lade Schützen..." : (availableShootersForDropdown.length === 0 ? "Keine Schützen" : "Schütze wählen")}
                options={availableShootersForDropdown.filter(sh => sh.id).map(sh => ({ value: sh.id, label: sh.name }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="score">Ergebnis (Ringe)</Label>
              <Input 
                id="score" 
                type="number" 
                value={score} 
                className="w-40 text-center text-lg h-10"
                onChange={(e) => {
                  const value = e.target.value;
                  setScore(value);
                  
                  if (value && selectedLeagueId && selectedShooterId && selectedTeamId) {
                    const scoreVal = parseInt(value);
                    const league = availableLeaguesForSeason.find(l => l.id === selectedLeagueId);
                    if (league && !isNaN(scoreVal)) {
                      const { maxRings: maxScore } = getLeagueShotConfig(league);
                      const check = {
                        isValid: scoreVal >= 0 && scoreVal <= maxScore,
                        warning: scoreVal < 0 ? 'Negative Werte nicht möglich' : 
                                scoreVal > maxScore ? `Maximum für ${league.type}: ${maxScore} Ringe` : 
                                scoreVal < maxScore * 0.5 ? `${scoreVal} Ringe sehr niedrig für ${league.type}` : null
                      };
                      if (!check.isValid || check.warning) {
                        toast({
                          title: check.isValid ? "⚠️ Warnung" : "❌ Ungültiger Wert",
                          description: check.warning,
                          variant: check.isValid ? "default" : "destructive",
                          duration: 3000
                        });
                      }
                      
                      // Erweiterte Plausibilitätsprüfung
                      if (check.isValid) {
                        const shooter = allShootersFromDB.find(s => s.id === selectedShooterId);
                        const team = allTeamsInSelectedLeague.find(t => t.id === selectedTeamId);
                        const season = allSeasons.find(s => s.id === selectedSeasonId);
                        
                        if (shooter && team && season) {
                          plausibilityService.checkScorePlausibility(
                            selectedShooterId,
                            shooter.name,
                            selectedTeamId,
                            team.name,
                            scoreVal,
                            league.type,
                            season.competitionYear
                          ).then(warnings => {
                            if (warnings.length > 0) {
                              toast({
                                title: "⚠️ Plausibilitätswarnung",
                                description: warnings[0].message,
                                variant: "default",
                                duration: 5000
                              });
                            }
                          }).catch(error => {
                            logWarn('Plausibility check failed:', error);
                          });
                        }
                      }
                    }
                  }
                }}
                disabled={!selectedShooterId}
              />
            </div>

          </div>
          

          

          
          <div className="space-y-3 pt-2">
            <Label>Ergebnistyp</Label>
            <RadioGroup value={resultType} onValueChange={(value) => setResultType(value as "regular" | "pre" | "post")} className="flex flex-col md:flex-row md:space-x-4 space-y-2 md:space-y-0">
              <div className="flex items-center space-x-2"><RadioGroupItem value="regular" id="r-regular" /><Label htmlFor="r-regular">Regulär</Label></div>
              <div className="flex items-center space-x-2"><RadioGroupItem value="pre" id="r-pre" /><Label htmlFor="r-pre">Vorschießen</Label></div>
              <div className="flex items-center space-x-2"><RadioGroupItem value="post" id="r-post" /><Label htmlFor="r-post">Nachschießen</Label></div>
            </RadioGroup>
          </div>
          
          <div className="flex justify-end pt-4">
            <Button onClick={handleAddToList} disabled={!selectedShooterId || !selectedRound || !score} className="w-full md:w-auto">
              <PlusCircle className="mr-2 h-5 w-5" /> Zur Liste hinzufügen
            </Button>
          </div>
        </CardContent>
      </Card>



      {archiv.length > 0 && user?.uid && (
        <Card className="shadow-md mt-6 border-amber-400">
          <CardHeader><CardTitle className="text-base">Nicht gespeicherte Ergebnisse aus einer abgeschlossenen Saison ({archiv.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Diese Ergebnisse wurden auf diesem Gerät gesichert, aber nie gespeichert. Die Saison läuft nicht mehr,
              deshalb können sie hier nicht mehr eingetragen werden. Bitte als Datei an den RWK-Leiter weitergeben.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => {
                const blob = new Blob([archivAlsText(archiv)], { type: 'text/plain;charset=utf-8' });
                void browserDownload(blob, 'nicht-gespeicherte-ergebnisse.txt', 'text/plain');
              }}>Als Datei sichern</Button>
              <Button variant="ghost" onClick={() => {
                if (!window.confirm('Die gesicherten Ergebnisse endgültig von diesem Gerät löschen?')) return;
                loescheArchivierteZwischenliste(user.uid);
                setArchiv([]);
              }}>Verwerfen</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {pendingScores.length > 0 && (
        <Card className="shadow-md mt-6">
          <CardHeader><CardTitle>Vorgemerkte Ergebnisse ({pendingScores.length})</CardTitle></CardHeader>
          <CardContent>
            {/* Ehrlicher Hinweis zur Gerätesicherung (siehe zwischenliste-speicher.ts: 24 Stunden) */}
            <p className="mb-4 text-xs text-muted-foreground">
              Noch nicht gespeichert. Die Liste wird 24 Stunden auf diesem Gerät gesichert und bei einer Abmeldung
              wiederhergestellt. Im privaten Modus oder wenn der Browser Websitedaten löscht, geht sie verloren.
              Bitte zeitnah mit „Ergebnisse speichern“ übertragen.
            </p>
            {/* Warnung für automatisch erkannte Einträge */}
            {pendingScores.some(p => p.isOCRGenerated) && (
              <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-900/30 border-l-4 border-amber-400 dark:border-amber-500">
                <div className="flex items-center">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 mr-2" />
                  <p className="text-sm text-amber-800 dark:text-amber-100">
                    <strong>⚠️ WICHTIG:</strong> {pendingScores.filter(p => p.isOCRGenerated).length} 
                    Einträge automatisch erkannt. Namen sind zuverlässig - 
                    <strong>Ringzahlen prüfen!</strong>
                  </p>
                </div>
              </div>
            )}
            
            <div className="space-y-4">
              {pendingScores.map((entry) => {
                const confidence = entry.ocrConfidence || 1;
                const bgColor = entry.isOCRGenerated ? 
                  (confidence >= 0.8 ? 'bg-green-50 border-green-200' : 
                   confidence >= 0.6 ? 'bg-yellow-50 border-yellow-200' : 
                   'bg-red-50 border-red-200') : 'bg-white border-gray-200';
                
                return (
                  <div key={entry.tempId} className={`p-3 border rounded ${bgColor}`}>
                    <div className="space-y-3">
                      {/* Schützenname und Löschen-Button */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {entry.isOCRGenerated && (
                            <Zap className={`h-3 w-3 ${
                              confidence >= 0.8 ? 'text-green-500' : 
                              confidence >= 0.6 ? 'text-yellow-500' : 
                              'text-red-500'
                            }`} />
                          )}
                          <p className="font-medium">{entry.shooterName}</p>
                          {entry.isOCRGenerated && (
                            <div className="flex gap-1">
                              <span className="text-xs font-mono px-1 py-0.5 rounded bg-green-100 text-green-700">
                                Name: 95%
                              </span>
                              <span className={`text-xs font-mono px-1 py-0.5 rounded ${
                                confidence >= 0.8 ? 'bg-green-100 text-green-700' : 
                                confidence >= 0.6 ? 'bg-yellow-100 text-yellow-700' : 
                                'bg-red-100 text-red-700'
                              }`}>
                                Ringe: {Math.round((entry.ocrConfidence || 0.7) * 100)}%
                              </span>
                            </div>
                          )}
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => handleRemoveFromList(entry.tempId)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      
                      {/* Vereinsname */}
                      <p className="text-sm text-muted-foreground">{entry.teamName} - DG {entry.durchgang}</p>
                      
                      {/* Ringe-Eingabe */}
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Ringe:</span>
                        <div className="flex items-center gap-2">
                          <Input 
                            type="number" 
                            value={entry.totalRinge?.toString() || ''} 
                            onChange={(e) => {
                              const newScore = parseInt(e.target.value) || 0;
                              setPendingScores(prev => prev.map(p => 
                                p.tempId === entry.tempId ? {...p, totalRinge: newScore} : p
                              ));
                            }}
                            className="w-24 text-center text-lg h-10"
                          />
                        </div>
                      </div>
                      
                      {entry.isOCRGenerated && (
                        <p className="text-xs text-blue-700 dark:text-blue-300">
                          📝 Namen sind zuverlässig erkannt - ⚠️ Ringzahlen bitte prüfen!
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            
            <div className="flex justify-end pt-6">
              <Button onClick={handleFinalSave} size="lg" disabled={isSubmittingScores || pendingScores.length === 0} className="h-auto py-3">
                <div className="flex flex-col items-center">
                  <div className="flex items-center">
                    {isSubmittingScores && <Loader className="mr-2 h-4 w-4 animate-spin" />}
                    <span>{pendingScores.length} Ergebnisse speichern</span>
                  </div>
                  {handzettelFiles.length > 0 && (
                    <span className="text-sm opacity-90">+ {handzettelFiles.length} Handzettel senden</span>
                  )}
                </div>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {pendingScores.length === 0 && (
        <div className="mt-8 p-6 text-center text-muted-foreground bg-secondary/30 rounded-md">
          <CheckSquare className="mx-auto h-10 w-10 mb-3 text-primary/70" />
          <p className="text-base">Noch keine Ergebnisse zur Speicherung vorgemerkt.</p>
        </div>
      )}
    </div>
  );
}
