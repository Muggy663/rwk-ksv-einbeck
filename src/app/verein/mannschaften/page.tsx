
// /app/verein/mannschaften/page.tsx
"use client";
import React, { useState, useEffect, FormEvent, useMemo, useCallback, useRef } from 'react';
import { logError, logWarn, getErrorMessage } from '@/lib/utils/secure-logger';
import { formatGender } from '@/lib/utils/altersklassen';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Trash2, Loader2, AlertTriangle, InfoIcon, ChevronDown, ChevronRight } from 'lucide-react';
import { BackButton } from '@/components/ui/back-button';
import { HelpTooltip } from '@/components/ui/help-tooltip';
import {
  MobileTable as Table,
  MobileTableBody as TableBody,
  MobileTableCell as TableCell,
  MobileTableHead as TableHead,
  MobileTableHeader as TableHeader,
  MobileTableRow as TableRow,
} from "@/components/ui/mobile-table";
import { NativeSelect } from '@/components/ui/native-select';
import { GlobalResponsiveDialog } from '@/components/ui/global-responsive-dialog-wrapper';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription, // Use this one
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@/components/ui/alert-dialog";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription as UiAlertDescription } from "@/components/ui/alert"; // Renamed to avoid conflict
import { useVereinAuth } from '@/app/verein/layout';
import { useAuth } from '@/hooks/use-auth';
import type { Season, League, Club, Team, Shooter, TeamValidationInfo, FirestoreLeagueSpecificDiscipline } from '@/types/rwk';
import { MAX_SHOOTERS_PER_TEAM, getDisciplineCategory } from '@/types/rwk';
import { db } from '@/lib/firebase/config';
import {
  collection, doc, updateDoc, query,
  where, orderBy, documentId, writeBatch, getDoc as getFirestoreDoc, arrayUnion, arrayRemove
} from 'firebase/firestore';
import { getSeasonSpecificScoresCollection } from '@/lib/utils/collection-names';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { useToast } from '@/hooks/use-toast';
import { authFetch } from '@/lib/auth/authFetch';

const SEASONS_COLLECTION = "seasons";
const LEAGUES_COLLECTION = "rwk_leagues";
const CLUBS_COLLECTION = "clubs";
const TEAMS_COLLECTION = "rwk_teams";
const SHOOTERS_COLLECTION = "shooters";



export default function VereinMannschaftenPage() {
  const {
    userPermission,
    loadingPermissions,
    permissionError: contextPermissionError,
    assignedClubId, // Single assigned club ID from context
    currentClubId // Multi-Verein aktiver Club
  } = useVereinAuth();
  const { user } = useAuth();
  const { toast } = useToast();

  const [activeClubId, setActiveClubId] = useState<string | null>(null);
  const [activeClubName, setActiveClubName] = useState<string | null>(null);

  const [allSeasons, setAllSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');

  const [allLeagues, setAllLeagues] = useState<League[]>([]); // All leagues for naming and validation
  const [availableLeaguesForFilter, setAvailableLeaguesForFilter] = useState<League[]>([]);
  const [selectedLeagueIdFilter, setSelectedLeagueIdFilter] = useState<string>("");

  const [teamsOfActiveClub, setTeamsOfActiveClub] = useState<Team[]>([]);
  const [allClubsGlobal, setAllClubsGlobal] = useState<Club[]>([]); // For club name lookup

  const [allClubShootersForDialog, setAllClubShootersForDialog] = useState<Shooter[]>([]);
  const [allClubShootersForDisplay, setAllClubShootersForDisplay] = useState<Shooter[]>([]);
  const [allTeamsForValidation, setAllTeamsForValidation] = useState<TeamValidationInfo[]>([]);
  // Doppelstart-Hinweise (RWK-Ordnung §7): eigene Schützen-ID -> Mannschaften anderer Vereine im selben Jahr
  const [doppelstarts, setDoppelstarts] = useState<Record<string, Array<{ verein: string; mannschaft: string; leagueType: string; sicher: boolean }>>>({});
  const [doppelstartFehler, setDoppelstartFehler] = useState(false);

  const [isLoadingPageData, setIsLoadingPageData] = useState(true);
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  const [isLoadingDialogData, setIsLoadingDialogData] = useState(false);
  // Fehler beim Laden der Dialogdaten: Speichern bleibt gesperrt, bis erneut geladen wurde
  const [dialogLoadError, setDialogLoadError] = useState<string | null>(null);
  // Fehler beim Prüfen der Ergebnisse: Bearbeiten/Löschen bleibt im Zweifel gesperrt
  const [resultsCheckFailed, setResultsCheckFailed] = useState(false);
  const [teamsLoadError, setTeamsLoadError] = useState<string | null>(null);
  const [initialLoadError, setInitialLoadError] = useState<string | null>(null);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);
  const [isDeletingTeam, setIsDeletingTeam] = useState(false);
  const teamsRequestIdRef = useRef(0);
  const dialogRequestIdRef = useRef(0);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [currentTeam, setCurrentTeam] = useState<Partial<Team> & { id?: string } | null>(null);
  const [formMode, setFormMode] = useState<'new' | 'edit'>('new');

  const [persistedShooterIdsForTeam, setPersistedShooterIdsForTeam] = useState<string[]>([]);
  const [selectedShooterIdsInForm, setSelectedShooterIdsInForm] = useState<string[]>([]);
  const [teamToDelete, setTeamToDelete] = useState<Team | null>(null);
  
  // Neue Zustandsvariablen für die vereinfachte Mannschaftsanlage
  const [teamStrength, setTeamStrength] = useState<string>("");
  const [suggestedTeamName, setSuggestedTeamName] = useState<string>("");
  const [shooterSearchQuery, setShooterSearchQuery] = useState<string>("");
  
  // Aufklappbare Schützen-Anzeige (aus Admin übernommen)
  const [expandedTeams, setExpandedTeams] = useState<Set<string>>(new Set());
  const [teamShooters, setTeamShooters] = useState<Map<string, Shooter[]>>(new Map());
  const [loadingShooters, setLoadingShooters] = useState<Set<string>>(new Set());
  const [teamsWithResults, setTeamsWithResults] = useState<Set<string>>(new Set());

  const isVereinsvertreter = userPermission?.clubRoles && 
                           Object.values(userPermission.clubRoles).includes('SPORTLEITER');
  const isAdmin = userPermission?.role === 'superadmin';

  const selectedSeasonStatus = allSeasons.find(s => s.id === selectedSeasonId)?.status;
  const isReadOnly = selectedSeasonStatus === 'Laufend';

  // Effect 1: Set activeClubId and activeClubName based on userPermission from context
  useEffect(() => {

    if (!loadingPermissions) {
      const effectiveClubId = currentClubId || assignedClubId;
      if (effectiveClubId && typeof effectiveClubId === 'string' && effectiveClubId.trim() !== '') {
        setActiveClubId(effectiveClubId);
        const clubInfo = allClubsGlobal.find(c => c.id === effectiveClubId);
        if (clubInfo) {
          setActiveClubName(clubInfo.name);

        } else if (allClubsGlobal.length > 0) { // Attempt to find it if allClubsGlobal is already populated
          logWarn("VMP DEBUG: Club info for assignedClubId not found in allClubsGlobal. This might be a timing issue or invalid ID.");
          // Optionally, fetch if not found, but allClubsGlobal should be loaded by fetchInitialData
        }
      } else {
        logWarn("VMP DEBUG: No valid effectiveClubId from context. Setting activeClub to null.", { currentClubId, assignedClubId });
        setActiveClubId(null);
        setActiveClubName(null);
      }
    }
  }, [assignedClubId, currentClubId, loadingPermissions, allClubsGlobal]);


  // Effect 2: Fetch initial global data (seasons, all leagues, all clubs)
  const fetchInitialData = useCallback(async () => {

    setIsLoadingPageData(true);
    setInitialLoadError(null);
    try {
      const seasonsSnapshotPromise = getDocsRobust(query(collection(db, SEASONS_COLLECTION), orderBy("competitionYear", "desc")));
      const leaguesSnapshotPromise = getDocsRobust(query(collection(db, LEAGUES_COLLECTION), orderBy("name", "asc")));
      const clubsSnapshotPromise = getDocsRobust(query(collection(db, CLUBS_COLLECTION), orderBy("name", "asc")));

      const [seasonsSnapshot, leaguesSnapshot, clubsSnapshot] = await Promise.all([
        seasonsSnapshotPromise, leaguesSnapshotPromise, clubsSnapshotPromise
      ]);

      // Alle Saisons laden, aber nur Saisons mit Status "Anmeldung möglich" oder "Laufend" anzeigen
      const fetchedSeasons = seasonsSnapshot.docs.map(sDoc => ({ id: sDoc.id, ...sDoc.data() } as Season))
        .filter(s => s.id && typeof s.id === 'string' && s.id.trim() !== "" && (s.status === 'Anmeldung möglich' || s.status === 'Laufend'));
      setAllSeasons(fetchedSeasons);


      const fetchedLeaguesRaw = leaguesSnapshot.docs.map(lDoc => ({ id: lDoc.id, ...lDoc.data() } as League));
      const fetchedLeagues = fetchedLeaguesRaw.filter(l => l.id && typeof l.id === 'string' && l.id.trim() !== "");
      setAllLeagues(fetchedLeagues);

      
      const fetchedClubsRaw = clubsSnapshot.docs.map(cDoc => ({ id: cDoc.id, ...cDoc.data() } as Club));
      const fetchedClubs = fetchedClubsRaw.filter(c => c.id && typeof c.id === 'string' && c.id.trim() !== "");
      setAllClubsGlobal(fetchedClubs);


    } catch (error) {
      logError("VMP DEBUG: fetchInitialData - Error fetching initial page data:", error);
      setInitialLoadError((error as Error).message || 'Unbekannter Fehler');
      toast({ title: "Fehler Basisdaten", description: (error as Error).message, variant: "destructive" });
    } finally {
      setIsLoadingPageData(false);

    }
  }, [toast]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);


  // Effect 3: Populate availableLeaguesForFilter dropdown based on selectedSeason and teams of active club
  const calculatedAvailableLeaguesForFilter = useMemo(() => {

    if (!selectedSeasonId || !activeClubId || !allLeagues || allLeagues.length === 0) {
      return [];
    }
    const currentYear = allSeasons.find(s => s.id === selectedSeasonId)?.competitionYear;
    if (currentYear === undefined) { // Check for undefined explicitly
      return [];
    }
  
    // Get league IDs from teams that belong to the active club and the selected competition year
    const leagueIdsOfActiveClubTeamsInYear = Array.from(new Set(
      teamsOfActiveClub // Use teamsOfActiveClub which is already filtered for activeClubId and current year
        .filter(team => team.leagueId) // Ensure leagueId exists
        .map(team => team.leagueId!)
    ));
  
    // Nur Ligen anzeigen, in denen der Verein Mannschaften hat
    const filtered = allLeagues.filter(l =>
      l.seasonId === selectedSeasonId && // Belongs to the selected season
      leagueIdsOfActiveClubTeamsInYear.includes(l.id) && // The active club has a team in this league for this season
      l.id && typeof l.id === 'string' && l.id.trim() !== ""
    );

    return filtered.sort((a,b) => (a.order || 0) - (b.order || 0));
  }, [selectedSeasonId, activeClubId, allLeagues, allSeasons, teamsOfActiveClub]);

  useEffect(() => {
    setAvailableLeaguesForFilter(calculatedAvailableLeaguesForFilter);
  }, [calculatedAvailableLeaguesForFilter]);


  // Effect 4: Fetch teams for the active club and selected season
  const fetchTeamsForClubAndSeason = useCallback(async () => {
    if (!activeClubId || !selectedSeasonId) {
      setTeamsOfActiveClub([]);

      return;
    }

    const requestId = ++teamsRequestIdRef.current;
    setIsLoadingTeams(true);
    setTeamsLoadError(null);
    try {
      const selectedSeasonData = allSeasons.find(s => s.id === selectedSeasonId);
      if (!selectedSeasonData?.competitionYear) {
        setTeamsOfActiveClub([]);
        logWarn("VMP DEBUG: fetchTeamsForClubAndSeason - No competitionYear for selectedSeasonId:", selectedSeasonId);
        setIsLoadingTeams(false);
        return;
      }

      let teamsQueryConstraints: any[] = [
        where("clubId", "==", activeClubId),
        where("competitionYear", "==", selectedSeasonData.competitionYear),
      ];
      // Only add leagueId filter if a specific league is selected
      if (selectedLeagueIdFilter && selectedLeagueIdFilter !== "") {
          teamsQueryConstraints.push(where("leagueId", "==", selectedLeagueIdFilter));
      }


      const teamsQuery = query(collection(db, TEAMS_COLLECTION), ...teamsQueryConstraints, orderBy("name", "asc"));
      const querySnapshot = await getDocsRobust(teamsQuery);
      if (requestId !== teamsRequestIdRef.current) return; // veraltete Antwort verwerfen
      let fetchedTeams = querySnapshot.docs.map(d => ({ id: d.id, ...d.data(), shooterIds: (d.data().shooterIds || []) as string[] } as Team));
      
      // Client-seitiger Filter: Nur Teams anzeigen, die zur Disziplin der Saison passen
      if (selectedSeasonData.name) {
        const seasonName = selectedSeasonData.name.toLowerCase();
        if (seasonName.includes('kleinkaliber')) {
          // Nur KKG und KKP Teams anzeigen
          fetchedTeams = fetchedTeams.filter(team => 
            team.leagueType === 'KKG' || team.leagueType === 'KKP'
          );
        } else if (seasonName.includes('luftgewehr')) {
          // Nur LGA und LGS Teams anzeigen
          fetchedTeams = fetchedTeams.filter(team => 
            team.leagueType === 'LGA' || team.leagueType === 'LGS' || team.leagueType === 'LG'
          );
        } else if (seasonName.includes('luftpistole')) {
          // Nur LP Teams anzeigen
          fetchedTeams = fetchedTeams.filter(team => 
            team.leagueType === 'LP'
          );
        }
      }
      
      setTeamsOfActiveClub(fetchedTeams);

    } catch (error) {
      if (requestId !== teamsRequestIdRef.current) return;
      logError("VMP DEBUG: fetchTeamsForClubAndSeason - Error:", error);
      toast({ title: "Fehler Mannschaftsladung", description: (error as Error).message, variant: "destructive" });
      setTeamsOfActiveClub([]);
      setTeamsLoadError((error as Error).message || 'Unbekannter Fehler');
    } finally {
      if (requestId === teamsRequestIdRef.current) setIsLoadingTeams(false);
    }
  }, [activeClubId, selectedSeasonId, selectedLeagueIdFilter, allSeasons, toast]);

  useEffect(() => {

    if (activeClubId && selectedSeasonId) { // Only fetch if both are set
      fetchTeamsForClubAndSeason();
      // Lade auch Schützen für Anzeige
      fetchShootersForDisplay();
    } else {
      setTeamsOfActiveClub([]); // Clear teams if no active club or season
      setAllClubShootersForDisplay([]);
    }
  }, [activeClubId, selectedSeasonId, selectedLeagueIdFilter, fetchTeamsForClubAndSeason]);

  const fetchShootersForDisplay = async () => {
    if (!activeClubId) return;
    
    try {
      // Vereinszuordnung: clubId (aktuell) + kmClubId (Altdaten). rwkClubId existiert real nicht.
      const [s1, s3] = await Promise.all([
        getDocsRobust(query(collection(db, SHOOTERS_COLLECTION), where('clubId', '==', activeClubId))),
        getDocsRobust(query(collection(db, SHOOTERS_COLLECTION), where('kmClubId', '==', activeClubId)))
      ]);

      const uniqueShooters = new Map<string, Shooter>();
      [s1, s3].forEach(snapshot => {
        snapshot.docs.forEach(d => {
          if (!uniqueShooters.has(d.id)) {
            uniqueShooters.set(d.id, { id: d.id, ...d.data(), teamIds: d.data().teamIds || [] } as Shooter);
          }
        });
      });

      setAllClubShootersForDisplay(Array.from(uniqueShooters.values()));
    } catch (error) {
      // Bestehende Anzeige bleibt unverändert (keine leere Liste als Ersatz)
      logError('Fehler beim Laden der Schützen für Anzeige:', error);
      toast({ title: "Schützen konnten nicht geladen werden", description: "Die Schützenanzeige ist möglicherweise unvollständig. Bitte Seite neu laden.", variant: "destructive" });
    }
  };

  // Check which teams have results
  const checkTeamsWithResults = useCallback(async () => {
    if (!selectedSeasonId || teamsOfActiveClub.length === 0) {
      setTeamsWithResults(new Set());
      return;
    }

    try {
      const currentSeason = allSeasons.find(s => s.id === selectedSeasonId);
      if (!currentSeason?.competitionYear) return;

      const teamIds = teamsOfActiveClub.map(team => team.id).filter(Boolean) as string[];
      if (teamIds.length === 0) return;

      // Alle vorkommenden Disziplin-Collections ermitteln (nicht nur KK!). Sonst
      // würden Teams in LG/LP/KKP mit Ergebnissen übersehen und könnten trotz
      // vorhandener Ergebnisse gelöscht/bearbeitet werden.
      const collectionNames = new Set<string>();
      for (const team of teamsOfActiveClub) {
        const typ = (team.leagueType as FirestoreLeagueSpecificDiscipline) || 'KKG';
        collectionNames.add(getSeasonSpecificScoresCollection(currentSeason.competitionYear, typ));
      }
      // Sicherheitsnetz: KK immer mitprüfen (Default für Teams ohne leagueType).
      collectionNames.add(getSeasonSpecificScoresCollection(currentSeason.competitionYear, 'KKG'));

      const teamsWithResultsSet = new Set<string>();

      // Pro Collection: teamId-'in'-Query in 30er-Blöcke chunken (Firestore-Limit).
      for (const collectionName of collectionNames) {
        for (let i = 0; i < teamIds.length; i += 30) {
          const block = teamIds.slice(i, i + 30);
          const scoresQuery = query(
            collection(db, collectionName),
            where('teamId', 'in', block),
            where('competitionYear', '==', currentSeason.competitionYear)
          );
          const scoresSnapshot = await getDocsRobust(scoresQuery);
          scoresSnapshot.docs.forEach(d => {
            const data = d.data();
            if (data.teamId) teamsWithResultsSet.add(data.teamId);
          });
        }
      }

      setTeamsWithResults(teamsWithResultsSet);
      setResultsCheckFailed(false);
    } catch (error) {
      // Im Zweifel sperren: alle Mannschaften gelten als "hat Ergebnisse", bis die Prüfung gelingt
      logError('Fehler beim Prüfen der Ergebnisse:', error);
      setTeamsWithResults(new Set(teamsOfActiveClub.map(t => t.id).filter(Boolean) as string[]));
      setResultsCheckFailed(true);
    }
  }, [selectedSeasonId, teamsOfActiveClub, allSeasons]);

  useEffect(() => {
    checkTeamsWithResults();
  }, [checkTeamsWithResults]);


  // Effect 5: Fetch data for the dialog (shooters of the club, all teams for year for validation)
  const fetchDialogData = useCallback(async () => {
    const clubIdForDialog = activeClubId;
    const seasonForDialog = allSeasons.find(s => s.id === selectedSeasonId);
    const compYearForDialog = seasonForDialog?.competitionYear;

    if (!isFormOpen || !clubIdForDialog || compYearForDialog === undefined) {
      setAllClubShootersForDialog([]);
      setAllTeamsForValidation([]);
      setDialogLoadError(null);
      setIsLoadingDialogData(false);
      return;
    }

    const requestId = ++dialogRequestIdRef.current;
    setIsLoadingDialogData(true);
    setDialogLoadError(null);
    try {
      const teamsForYearQuery = query(collection(db, TEAMS_COLLECTION), where("competitionYear", "==", compYearForDialog));

      // Vereinszuordnung: clubId (aktuell) + kmClubId (Altdaten). rwkClubId existiert real nicht.
      const [s1, s3, teamsForYearSnapshot] = await Promise.all([
        getDocsRobust(query(collection(db, SHOOTERS_COLLECTION), where('clubId', '==', clubIdForDialog))),
        getDocsRobust(query(collection(db, SHOOTERS_COLLECTION), where('kmClubId', '==', clubIdForDialog))),
        getDocsRobust(teamsForYearQuery)
      ]);
      if (requestId !== dialogRequestIdRef.current) return; // veraltete Antwort verwerfen

      const uniqueShooters = new Map<string, Shooter>();
      [s1, s3].forEach(snapshot => {
        snapshot.docs.forEach(d => {
          if (!uniqueShooters.has(d.id)) {
            uniqueShooters.set(d.id, { id: d.id, ...d.data(), teamIds: d.data().teamIds || [] } as Shooter);
          }
        });
      });

      setAllClubShootersForDialog(Array.from(uniqueShooters.values()).sort((a, b) => (a.name || '').localeCompare(b.name || '')));

      const leagueMap = new Map(allLeagues.map(l => [l.id, l]));
      const teamsForValidationData: TeamValidationInfo[] = teamsForYearSnapshot.docs.map(d => {
        const teamData = d.data() as Team;
        const leagueInfo = teamData.leagueId ? leagueMap.get(teamData.leagueId) : null;
        return {
          ...teamData,
          id: d.id,
          shooterIds: teamData.shooterIds || [],
          leagueType: leagueInfo?.type,
          leagueCompetitionYear: leagueInfo?.competitionYear,
          currentShooterCount: (teamData.shooterIds || []).length,
        };
      });
      setAllTeamsForValidation(teamsForValidationData);

      // Doppelstart-Prüfung im Hintergrund (Server, weil fremde Vereine nicht im Browser gelesen werden).
      // Nur ein Hinweis: Fehler sperren das Formular nicht.
      setDoppelstartFehler(false);
      authFetch(`/api/rwk/doppelstart?clubId=${encodeURIComponent(clubIdForDialog)}&jahr=${compYearForDialog}`)
        .then(async (res) => {
          const json = await res.json().catch(() => ({}));
          if (requestId !== dialogRequestIdRef.current) return;
          if (!res.ok || !json?.success) throw new Error(json?.error || `Status ${res.status}`);
          setDoppelstarts(json.data || {});
        })
        .catch((e) => {
          if (requestId !== dialogRequestIdRef.current) return;
          logWarn('Doppelstart-Prüfung nicht möglich:', e instanceof Error ? e.message : String(e));
          setDoppelstarts({});
          setDoppelstartFehler(true);
        });

    } catch (error) {
      if (requestId !== dialogRequestIdRef.current) return;
      logError("VMP DIALOG DEBUG: Error fetching dialog data:", error);
      // Keine leere Liste als Ersatz: Formular bleibt gesperrt, bis erneut geladen wurde
      setAllClubShootersForDialog([]);
      setAllTeamsForValidation([]);
      setDialogLoadError((error as Error).message || 'Unbekannter Fehler');
      toast({title: "Fehler Dialogdaten", description: (error as Error).message, variant: "destructive"});
    } finally {
      if (requestId === dialogRequestIdRef.current) setIsLoadingDialogData(false);
    }
  }, [isFormOpen, activeClubId, selectedSeasonId, allSeasons, allLeagues, toast]);

  useEffect(() => {
    if (isFormOpen) {
      fetchDialogData();
    }
  }, [isFormOpen, fetchDialogData]);

  // Effect 6: Set initial shooter selection in dialog for edit mode
  useEffect(() => {
    if (isFormOpen && formMode === 'edit' && currentTeam?.id && !isLoadingDialogData) {
        const teamBeingEdited = teamsOfActiveClub.find(t => t.id === currentTeam.id);
        const persistedIds = teamBeingEdited?.shooterIds || currentTeam?.shooterIds || [];
        setPersistedShooterIdsForTeam(persistedIds);

        // Alle gespeicherten Schützen bleiben ausgewählt, auch wenn sie nicht zu den geladenen
        // Vereinsschützen gehören (sie werden im Formular als "nicht im Verein gefunden" angezeigt
        // und nur entfernt, wenn der Nutzer sie ausdrücklich entfernt).
        setSelectedShooterIdsInForm(persistedIds);

    } else if (isFormOpen && formMode === 'new') {
        setSelectedShooterIdsInForm([]);
        setPersistedShooterIdsForTeam([]);

    }
  }, [isFormOpen, formMode, currentTeam?.id, currentTeam?.shooterIds, teamsOfActiveClub, isLoadingDialogData, allClubShootersForDialog]);


  const handleAddNewTeam = () => {
    if (!isVereinsvertreter) { toast({ title: "Keine Berechtigung", variant: "destructive" }); return; }
    if (!activeClubId || !selectedSeasonId) {
      toast({ title: "Verein/Saison fehlt", description: "Bitte zuerst Verein und Saison auswählen.", variant: "destructive" }); return;
    }
    const currentSeasonData = allSeasons.find(s => s.id === selectedSeasonId);
    if (!currentSeasonData) {
      toast({ title: "Saisonfehler", description: "Ausgewählte Saisondaten nicht gefunden.", variant: "destructive" }); return;
    }
    setFormMode('new');
    setCurrentTeam({
      clubId: activeClubId,
      competitionYear: currentSeasonData.competitionYear,
      seasonId: selectedSeasonId,
      name: '',
      shooterIds: [],
      leagueId: null, // VV legt Team ohne direkte Liga-Zuweisung an
      captainName: '',
      captainEmail: '',
      captainPhone: '',
    });
    // Zurücksetzen der Mannschaftsstärke und des vorgeschlagenen Namens
    setTeamStrength("");
    setSuggestedTeamName("");
    setIsFormOpen(true);
  };

  const handleEditTeam = (team: Team) => {
    if (!isVereinsvertreter) { toast({ title: "Keine Berechtigung", variant: "destructive" }); return; }
    if (team.clubId !== activeClubId) {
      toast({ title: "Nicht autorisiert", description: "Du kannst nur Mannschaften deines aktuell ausgewählten Vereins bearbeiten.", variant: "destructive" }); return;
    }
    
    // Bei laufender Saison: nur Kontaktdaten bearbeitbar (kein Block mehr)
    if (!isReadOnly && !isAdmin && teamsWithResults.has(team.id)) {
      toast({ 
        title: "Bearbeitung nicht möglich", 
        description: "Diese Mannschaft hat bereits Ergebnisse eingetragen. Nur der RWK-Leiter (Admin) kann Mannschaften mit Ergebnissen bearbeiten.", 
        variant: "destructive",
        duration: 8000
      }); 
      return; 
    }
    
    setFormMode('edit');
    setCurrentTeam(team);
    
    // Versuche, die Mannschaftsstärke aus dem Namen zu extrahieren (z.B. "Verein I" -> "I")
    const strengthMatch = team.name.match(/\s([IVX]+)$/);
    if (strengthMatch) {
      setTeamStrength(strengthMatch[1]);
    } else {
      setTeamStrength("");
    }
    
    setSuggestedTeamName(team.name);
    setIsFormOpen(true);
  };

  const handleDeleteConfirmation = (team: Team) => {
    if (!isVereinsvertreter) { toast({ title: "Keine Berechtigung", variant: "destructive" }); return; }
    if (team.clubId !== activeClubId) { toast({ title: "Nicht autorisiert", variant: "destructive" }); return; }
    
    // Prüfung ob Team Liga zugewiesen hat und Benutzer kein Admin ist
    if (!isAdmin && team.leagueId) {
      toast({ 
        title: "Löschen nicht möglich", 
        description: "Diese Mannschaft hat eine Liga zugewiesen. Nur der RWK-Leiter (Admin) kann Mannschaften mit Liga-Zuweisung löschen.", 
        variant: "destructive",
        duration: 8000
      }); 
      return; 
    }
    
    // Zusätzliche Prüfung ob Team Ergebnisse hat und Benutzer kein Admin ist
    if (!isAdmin && teamsWithResults.has(team.id)) {
      toast({ 
        title: "Löschen nicht möglich", 
        description: "Diese Mannschaft hat bereits Ergebnisse eingetragen. Nur der RWK-Leiter (Admin) kann Mannschaften mit Ergebnissen löschen.", 
        variant: "destructive",
        duration: 8000
      }); 
      return; 
    }
    
    setTeamToDelete(team);
    // setIsAlertOpen(true); // This should be handled by AlertDialogTrigger
  };

  const handleDeleteTeam = async () => {
    if (!teamToDelete || !teamToDelete.id || !userPermission?.uid || !isVereinsvertreter || teamToDelete.clubId !== activeClubId) {
        toast({ title: "Fehler beim Löschen", description:"Voraussetzungen nicht erfüllt.", variant: "destructive" });
        setTeamToDelete(null); 
        return;
    }
    setIsDeletingTeam(true);
    try {
      const batch = writeBatch(db);
      const teamDocRef = doc(db, TEAMS_COLLECTION, teamToDelete.id);
      batch.delete(teamDocRef);

      const shooterIdsInDeletedTeam = teamToDelete.shooterIds || [];
      shooterIdsInDeletedTeam.forEach(shooterId => {
        if (shooterId && typeof shooterId === 'string' && shooterId.trim() !== '') {
            const shooterDocRef = doc(db, SHOOTERS_COLLECTION, shooterId);
            batch.update(shooterDocRef, { teamIds: arrayRemove(teamToDelete.id) });
        }
      });
      
      await batch.commit();
      toast({ 
        title: "✅ Mannschaft gelöscht", 
        description: `"${teamToDelete.name}" wurde erfolgreich entfernt.`,
        className: "border-green-500 bg-green-50"
      });
      fetchTeamsForClubAndSeason(); // Refetch teams for the current view
    } catch (error: any) {
      logError("VMP DEBUG: Error deleting team:", error);
      toast({ title: "Fehler beim Löschen", description: error.message || "Unbekannter Fehler", variant: "destructive" });
    } finally {
      setIsDeletingTeam(false);
      setTeamToDelete(null); 
      // setIsAlertOpen(false); // Should be handled by AlertDialog onOpenChange
    }
  };
  
  const handleSubmitTeamForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmittingForm) return; // Doppelklick verhindern
    setIsSubmittingForm(true);
    
    if (!isVereinsvertreter) { 
      toast({ title: "Keine Berechtigung", variant: "destructive" }); 
      setIsSubmittingForm(false); 
      return; 
    }

    if (!currentTeam || !currentTeam.name?.trim() || !activeClubId || !selectedSeasonId) {
      toast({ title: "Ungültige Eingabe", description: "Name der Mannschaft, Verein und Saison sind erforderlich.", variant: "destructive" });
      setIsSubmittingForm(false); 
      return;
    }

    // Bei laufender Saison: Speichert nur Kontaktdaten
    if (isReadOnly && !isAdmin) {
      try {
        const teamDocRef = doc(db, TEAMS_COLLECTION, currentTeam.id!);
        await updateDoc(teamDocRef, {
          captainName: currentTeam.captainName?.trim() || '',
          captainEmail: currentTeam.captainEmail?.trim() || '',
          captainPhone: currentTeam.captainPhone?.trim() || '',
        });
        toast({ title: "✅ Kontaktdaten gespeichert", description: "Mannschaftsführer-Daten wurden aktualisiert.", duration: 4000 });
        setIsFormOpen(false);
        setCurrentTeam(null);
        fetchTeamsForClubAndSeason();
      } catch (error: any) {
        toast({ title: "Fehler", description: error.message, variant: "destructive" });
      } finally {
        setIsSubmittingForm(false);
      }
      return;
    }

    // Ohne vollständig geladene Vereinsschützen und Mannschaften nicht speichern (sonst Datenverlust)
    if (isLoadingDialogData || dialogLoadError) {
      toast({ title: "Daten nicht vollständig geladen", description: "Die Schützen- und Mannschaftsdaten fehlen noch. Bitte zuerst erneut laden.", variant: "destructive" });
      setIsSubmittingForm(false);
      return;
    }

    const currentSeasonForSubmit = allSeasons.find(s => s.id === selectedSeasonId);
    if (!currentSeasonForSubmit || currentSeasonForSubmit.competitionYear === undefined) {
      logWarn("VMP SUBMIT VALIDATION FAILED: Season data not found or invalid for selectedSeasonId:", selectedSeasonId);
      toast({ title: "Ungültige Eingabe", description: "Saisondaten nicht gefunden oder ungültig.", variant: "destructive" });
      setIsSubmittingForm(false); return;
    }

    if (selectedShooterIdsInForm.length > MAX_SHOOTERS_PER_TEAM) {
        toast({ title: "Zu viele Schützen", description: `Maximal ${MAX_SHOOTERS_PER_TEAM} Schützen ausgewählt. Bitte Auswahl korrigieren.`, variant: "destructive" });
        setIsSubmittingForm(false); return;
    }

    setIsSubmittingForm(true);

    const teamDataToSave: Omit<Team, 'id'> & { id?: string } = {
      name: currentTeam.name.trim(),
      clubId: activeClubId,
      seasonId: currentSeasonForSubmit.id,
      competitionYear: currentSeasonForSubmit.competitionYear,
      leagueId: formMode === 'new' ? null : (currentTeam.leagueId || null),
      leagueType: currentTeam.leagueType,
      shooterIds: selectedShooterIdsInForm,
      captainName: currentTeam.captainName?.trim() || '',
      captainEmail: currentTeam.captainEmail?.trim() || '',
      captainPhone: currentTeam.captainPhone?.trim() || '',
      outOfCompetition: currentTeam.outOfCompetition || false,
      outOfCompetitionReason: currentTeam.outOfCompetitionReason?.trim() || '',
    };
    
    const teamLeagueData = teamDataToSave.leagueId ? allLeagues.find(l => l.id === teamDataToSave.leagueId) : null;
    const categoryOfCurrentTeamForValidation = teamLeagueData?.type;
    
    if (teamLeagueData && categoryOfCurrentTeamForValidation && teamDataToSave.competitionYear !== undefined) {
        for (const shooterId of selectedShooterIdsInForm) {
          const isNewAssignmentToThisTeam = formMode === 'new' || !persistedShooterIdsForTeam.includes(shooterId);
          if (isNewAssignmentToThisTeam) { 
            const shooterInfo = allClubShootersForDialog.find(s => s.id === shooterId);
            if (!shooterInfo?.id) continue; 

            let conflictFound = false;
            for (const existingTeamId of (shooterInfo.teamIds || [])) {
              if (formMode === 'edit' && currentTeam.id && existingTeamId === currentTeam.id) continue; 
              
              const teamValidationEntry = allTeamsForValidation.find(t => t.id === existingTeamId);
              if (teamValidationEntry?.leagueCompetitionYear === teamDataToSave.competitionYear) { 
                const categoryOfExistingTeam = teamValidationEntry.leagueType;
                if (categoryOfExistingTeam && categoryOfExistingTeam === categoryOfCurrentTeamForValidation) { 
                   conflictFound = true; break;
                }
              }
            }
            if (conflictFound) {
                 toast({ title: "Regelverstoß Schützenzuordnung", description: `${shooterInfo.name} ist bereits in einem ${categoryOfCurrentTeamForValidation}-Team in ${teamDataToSave.competitionYear} gemeldet.`, variant: "destructive", duration: 10000 });
                 setIsSubmittingForm(false); return;
            }
            // Doppelmitglied: dieselbe Person startet in dieser Disziplin schon für einen anderen Verein.
            // Nur Warnung (RWK-Ordnung §7: dann außer Konkurrenz), gespeichert wird trotzdem.
            const fremd = (doppelstarts[shooterId] || []).filter(t => !t.leagueType || t.leagueType === categoryOfCurrentTeamForValidation);
            if (fremd.length > 0) {
              const wer = shooterInfo.firstName && shooterInfo.lastName ? `${shooterInfo.firstName} ${shooterInfo.lastName}` : shooterInfo.name;
              toast({
                title: "Hinweis: möglicher Doppelstart",
                description: `${wer} steht ${teamDataToSave.competitionYear} in ${categoryOfCurrentTeamForValidation} schon für ${fremd.map(t => `${t.verein} (${t.mannschaft})`).join(', ')}. Nach RWK-Ordnung §7 darf ein Schütze pro Disziplin nur für einen Verein starten, sonst wird er außer Konkurrenz gewertet. Gespeichert wird trotzdem, bitte mit dem RWK-Leiter klären.`,
                duration: 15000,
              });
            }
          }
        }
    }
    
    try {
      const teamsCollectionRef = collection(db, TEAMS_COLLECTION);
      let duplicateQuery;
      const baseDuplicateConditions: any[] = [
        where("name", "==", teamDataToSave.name),
        where("clubId", "==", teamDataToSave.clubId),
        where("competitionYear", "==", teamDataToSave.competitionYear),
      ];
      
      // Füge leagueType zur Duplikat-Prüfung hinzu, damit gleiche Namen in verschiedenen Disziplinen erlaubt sind
      if (teamDataToSave.leagueType) {
        baseDuplicateConditions.push(where("leagueType", "==", teamDataToSave.leagueType));
      }

      if (formMode === 'edit' && currentTeam.id) {
        duplicateQuery = query(teamsCollectionRef, ...baseDuplicateConditions, where(documentId(), "!=", currentTeam.id));
      } else {
        duplicateQuery = query(teamsCollectionRef, ...baseDuplicateConditions);
      }
      // Schlägt die Prüfung fehl, wird nicht gespeichert (Fehler landet im catch unten)
      const duplicateSnapshot = await getDocsRobust(duplicateQuery);
      if (!duplicateSnapshot.empty) {
        toast({ title: "Doppelter Mannschaftsname", description: `Eine Mannschaft mit diesem Namen existiert bereits für diesen Verein und dieses Wettkampfjahr.`, variant: "destructive", duration: 8000});
        setIsSubmittingForm(false); 
        return; 
      }

      let teamIdForShooterUpdates: string = currentTeam.id || '';
      
      const originalShooterIds = formMode === 'edit' ? persistedShooterIdsForTeam : [];
      
      const shootersToAdd = selectedShooterIdsInForm.filter(id => !originalShooterIds.includes(id));
      // Nur ausdrücklich abgewählte Schützen entfernen (nicht alle, die in der Liste fehlen)
      const shootersToRemove = originalShooterIds.filter(id => !selectedShooterIdsInForm.includes(id));

      // Team und Schützen-Zuordnung in EINEM Batch (atomar, Dokument-ID vorab erzeugt)
      const speicherBatch = writeBatch(db);
      let emailNachSpeichern: (() => Promise<void>) | null = null;
      
      // SCHRITT 1: Team erstellen/aktualisieren
      if (formMode === 'new') {
        const newTeamRef = doc(collection(db, TEAMS_COLLECTION)); 
        teamIdForShooterUpdates = newTeamRef.id;
        const { id, ...dataForNewTeam } = teamDataToSave; 
        const teamData = {...dataForNewTeam, shooterIds: selectedShooterIdsInForm, leagueId: null, leagueType: currentTeam.leagueType || null };
        speicherBatch.set(newTeamRef, teamData);
        
        // E-Mail-Benachrichtigung: erst nach erfolgreichem Speichern, im Hintergrund mit Zeitlimit
        emailNachSpeichern = async () => {
        try {
          const clubName = allClubsGlobal.find(c => c.id === activeClubId)?.name || 'Unbekannter Verein';
          const seasonName = allSeasons.find(s => s.id === selectedSeasonId)?.name || 'Unbekannte Saison';
          
          // Namen der gemeldeten Schützen zur Kontrolle auflisten
          const schuetzenNamen = selectedShooterIdsInForm.map((sid, idx) => {
            const sh = allClubShootersForDialog.find(s => s.id === sid);
            const anzeige = sh
              ? (sh.firstName && sh.lastName ? `${sh.firstName} ${sh.lastName}` : (sh.name || 'Unbekannt'))
              : 'Unbekannt';
            return `  ${idx + 1}. ${anzeige}`;
          }).join('\n');

          const emailData = new FormData();
          emailData.append('subject', `🆕 Neue Mannschaft angelegt: ${dataForNewTeam.name}`);
          emailData.append('message', `Neue Mannschaft wurde angelegt:

Mannschaft: ${dataForNewTeam.name}
Verein: ${clubName}
Saison: ${seasonName}
Disziplin: ${dataForNewTeam.leagueType || 'Nicht angegeben'}
Außer Konkurrenz: ${dataForNewTeam.outOfCompetition ? 'Ja' : 'Nein'}

Gemeldete Schützen (${selectedShooterIdsInForm.length}):
${schuetzenNamen || '  (keine Schützen ausgewählt)'}

Angelegt von: ${user?.displayName || user?.email || 'Unbekannt'}`);
          // Empfänger: RWK-Leiter immer, zusätzlich der anlegende Nutzer (Kopie/Bestätigung)
          const recipients = [{name: 'RWK-Leiter', email: 'rwk-leiter-ksve@gmx.de'}];
          const creatorName = user?.displayName || user?.email || 'Unbekannt';
          if (
            user?.email &&
            user.email !== 'admin@rwk-einbeck.de' &&
            user.email.toLowerCase() !== 'rwk-leiter-ksve@gmx.de'
          ) {
            recipients.push({ name: creatorName, email: user.email });
          }
          emailData.append('recipients', JSON.stringify(recipients));
          
          await authFetch('/api/send-email', {
            method: 'POST',
            body: emailData,
            signal: AbortSignal.timeout(10000)
          });
        } catch (emailError) {
          logWarn('E-Mail-Benachrichtigung fehlgeschlagen:', getErrorMessage(emailError));
        }
        };
      } else if (formMode === 'edit' && currentTeam.id) {
        teamIdForShooterUpdates = currentTeam.id;
        const teamDocRef = doc(db, TEAMS_COLLECTION, teamIdForShooterUpdates);
        const { id, ...dataForTeamUpdate } = teamDataToSave; 
        // shooterIds nur über arrayUnion/arrayRemove ändern (keine komplette Liste überschreiben).
        // Beide Operationen auf demselben Feld gehen nicht in einem update, daher zwei Schreibvorgänge im Batch.
        const { shooterIds: _ignoriert, ...felderOhneSchuetzen } = dataForTeamUpdate;
        speicherBatch.update(teamDocRef, {
          ...felderOhneSchuetzen,
          ...(shootersToAdd.length > 0 ? { shooterIds: arrayUnion(...shootersToAdd) } : {}),
        } as any);
        if (shootersToRemove.length > 0) {
          speicherBatch.update(teamDocRef, { shooterIds: arrayRemove(...shootersToRemove) });
        }
      } else {
        throw new Error("Invalid form mode or missing team ID for edit.");
      }
      
      // SCHRITT 2: Schützen-Zuordnung (teamIds) im selben Batch.
      // Nur Schützen, die zu den geladenen Vereinsschützen gehören, werden angefasst.
      const bekannteShooterIds = new Set(allClubShootersForDialog.map(s => s.id));
      const validShootersToAdd = shootersToAdd.filter(id => bekannteShooterIds.has(id));
      const validShootersToRemove = shootersToRemove.filter(id => bekannteShooterIds.has(id));

      for (const shooterId of validShootersToAdd) {
        speicherBatch.update(doc(db, SHOOTERS_COLLECTION, shooterId), {
          teamIds: arrayUnion(teamIdForShooterUpdates),
        });
      }
      for (const shooterId of validShootersToRemove) {
        speicherBatch.update(doc(db, SHOOTERS_COLLECTION, shooterId), {
          teamIds: arrayRemove(teamIdForShooterUpdates),
        });
      }
      await speicherBatch.commit();

      // Erfolgsmeldung erst nach dem Commit
      if (formMode === 'new') {
        toast({ 
          title: "✅ Mannschaft erfolgreich erstellt!", 
          description: `"${teamDataToSave.name}" wurde angelegt und ist jetzt in der Liste sichtbar.`,
          duration: 5000,
          className: "border-green-500 bg-green-50"
        });
        // E-Mail im Hintergrund, Dialog und Speichern hängen nicht davon ab
        if (emailNachSpeichern) void emailNachSpeichern();
      } else {
        toast({ 
          title: "✅ Mannschaft erfolgreich gespeichert!", 
          description: `"${teamDataToSave.name}" wurde aktualisiert und Änderungen sind sofort sichtbar.`,
          duration: 5000,
          className: "border-green-500 bg-green-50"
        });
      }
      setIsFormOpen(false);
      setCurrentTeam(null);
      setSelectedShooterIdsInForm([]);
      setPersistedShooterIdsForTeam([]);
      // Cache für aufgeklappte Schützen-Anzeige leeren und neu laden erzwingen
      setTeamShooters(new Map());
      setExpandedTeams(new Set());
      fetchTeamsForClubAndSeason(); // Refetch teams
    } catch (error: any) {
      logError("Error saving team or updating shooters:", error);
      const action = formMode === 'new' ? 'erstellen' : 'aktualisieren';
      toast({ title: `Fehler beim ${action}`, description: error.message || "Unbekannter Fehler", variant: "destructive" });
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleFormInputChange = (
    field: keyof Pick<Team, 'name' | 'captainName' | 'captainEmail' | 'captainPhone'>, 
    value: string | null
  ) => {
    setCurrentTeam(prev => prev ? ({ ...prev, [field]: value }) : null);
  };
  
  // Funktion zur Generierung von Mannschaftsnamen basierend auf Verein und Stärke
  const generateTeamName = useCallback((clubName: string | null, strength: string): string => {
    if (!clubName) return strength;
    
    // Wenn der Vereinsname ein Kürzel enthält (in Klammern), verwenden wir das
    const clubShortMatch = clubName.match(/\(([^)]+)\)/);
    const clubShort = clubShortMatch ? clubShortMatch[1] : clubName;
    
    // Wenn kein Kürzel gefunden wurde, verwenden wir den vollen Namen
    return `${clubShort} ${strength}`;
  }, []);
  
  // Handler für Änderungen an der Mannschaftsstärke
  const handleTeamStrengthChange = (value: string) => {
    setTeamStrength(value);
    
    // Automatisch den Mannschaftsnamen aktualisieren
    const newTeamName = generateTeamName(activeClubName, value);
    setSuggestedTeamName(newTeamName);
    
    // Aktualisiere das currentTeam-Objekt mit dem neuen Namen
    setCurrentTeam(prev => prev ? ({ ...prev, name: newTeamName }) : null);
  };

  // Römische Zahlen für die automatische Nummerierung (pro Disziplin).
  const ROEMISCH = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

  // Ermittelt die nächste freie Mannschaftsstärke für eine Disziplin (leagueType)
  // beim aktiven Verein – zählt bereits vorhandene Mannschaften DERSELBEN Disziplin.
  const naechsteStaerkeFuerDisziplin = (leagueType: string): string => {
    const anzahlGleicheDisziplin = teamsOfActiveClub.filter((t) => {
      if (t.leagueType !== leagueType) return false;
      // Einzelmeldungen nicht mitzählen (die haben keine reguläre Nummer)
      return !/einzel$/i.test((t.name || '').trim());
    }).length;
    return ROEMISCH[anzahlGleicheDisziplin] || String(anzahlGleicheDisziplin + 1);
  };

  // Handler für die Disziplin-Auswahl: schlägt beim NEUanlegen automatisch die
  // nächste freie Nummer + den passenden Namen für diese Disziplin vor.
  const handleDisciplineChange = (value: string) => {
    setCurrentTeam(prev => prev ? ({ ...prev, leagueType: value as FirestoreLeagueSpecificDiscipline }) : null);
    if (formMode !== 'new' || !value) return;

    const staerke = naechsteStaerkeFuerDisziplin(value);
    setTeamStrength(staerke);
    const newTeamName = generateTeamName(activeClubName, staerke);
    setSuggestedTeamName(newTeamName);
    setCurrentTeam(prev => prev ? ({ ...prev, leagueType: value as FirestoreLeagueSpecificDiscipline, name: newTeamName }) : null);
  };

 const handleShooterSelectionChange = (shooterId: string, isChecked: boolean) => {
    if (!isVereinsvertreter || isSubmittingForm || isLoadingDialogData) return;

    const teamBeingEdited = currentTeam;
    if (!teamBeingEdited || teamBeingEdited.competitionYear === undefined) {
        logWarn("VMP DIALOG ShooterSelect: currentTeam or its competitionYear is undefined for validation.");
        return;
    }
    
    const teamLeagueData = teamBeingEdited.leagueId ? allLeagues.find(l => l.id === teamBeingEdited.leagueId) : null;
    const categoryOfCurrentTeam = getDisciplineCategory(teamLeagueData?.type);
    const currentTeamCompYearForValidation = teamBeingEdited.competitionYear;



    if (isChecked) { 
      if (selectedShooterIdsInForm.length >= MAX_SHOOTERS_PER_TEAM) {
          toast({ title: "Maximale Schützenzahl erreicht", description: `Eine Mannschaft darf maximal ${MAX_SHOOTERS_PER_TEAM} Schützen haben.`, variant: "destructive" });
          return; 
      }
      // Disziplin-Konflikt-Prüfung
      if (teamLeagueData && currentTeamCompYearForValidation !== undefined) {
          const shooterBeingChecked = allClubShootersForDialog.find(s => s.id === shooterId);
          if (shooterBeingChecked?.id && (formMode === 'new' || !persistedShooterIdsForTeam.includes(shooterId))) { 
              let conflictFound = false;
              (shooterBeingChecked.teamIds || []).forEach(assignedTeamId => {
                  if (formMode === 'edit' && teamBeingEdited?.id === assignedTeamId) return; 
                  
                  const assignedTeamInfo = allTeamsForValidation.find(t => t.id === assignedTeamId);
                  if (assignedTeamInfo?.leagueCompetitionYear === currentTeamCompYearForValidation) { 
                      // Prüfe auf exakte Disziplin, nicht Kategorie - LGS und LGA sind verschiedene Disziplinen!
                      if (assignedTeamInfo.leagueType && assignedTeamInfo.leagueType === teamLeagueData.type) {
                          logWarn(`VMP DIALOG ShooterSelect: Conflict for ${shooterBeingChecked.name}. Already in ${assignedTeamInfo.name} (Discipline: ${assignedTeamInfo.leagueType}, Year: ${assignedTeamInfo.leagueCompetitionYear})`);
                          conflictFound = true;
                      }
                  }
              });
              if (conflictFound) {
                  toast({ title: "Regelverstoß", description: `${shooterBeingChecked.name} ist bereits in einem ${teamLeagueData.type}-Team dieses Jahres (${currentTeamCompYearForValidation}) gemeldet.`, variant: "destructive", duration: 7000 });
                  return; 
              }
          }
      } else if (teamLeagueData && !categoryOfCurrentTeam){
          logWarn("VMP DIALOG ShooterSelect: Cannot perform discipline conflict check because category of current team's league type is unknown or team has no league.", teamLeagueData?.type);
      } else if (!teamLeagueData) {

      }
    } 
    setSelectedShooterIdsInForm(prevSelectedIds =>
      isChecked ? [...prevSelectedIds, shooterId] : prevSelectedIds.filter(id => id !== shooterId)
    );
  };

  const getLeagueNameDisplay = (leagueId?: string | null): string => {
    if (!leagueId) return 'Nicht zugewiesen';
    const league = allLeagues.find(l => l.id === leagueId);
    if (!league) return 'Unbek. Liga';
    // Entferne "Gruppe" und "(Gruppe)" aus dem Namen
    let cleanName = league.name
      .replace(/\s*\(Gruppe\)\s*/g, '')
      .replace(/\s+Gruppe\s*$/g, '')
      .trim();
    return cleanName;
  };
  
  const getLeagueTypeDisplay = (team: Team): string => {
    let type = '';
    if (team.leagueId) {
      const league = allLeagues.find(l => l.id === team.leagueId);
      type = league?.type || '';
    }
    // Fallback: Verwende leagueType direkt vom Team
    if (!type) {
      type = team.leagueType || '-';
    }
    
    // Korrigiere alte "LG" Einträge zu "LGS" für Freihand
    if (type === 'LG') {
      return 'LGS';
    }
    return type;
  };

  // Erkennt eine Einzelmeldung: Name endet auf "Einzel" ODER weniger als 3 Schützen.
  const istEinzel = (team: Team): boolean => {
    if (/einzel$/i.test((team.name || '').trim())) return true;
    return (team.shooterIds?.length || 0) > 0 && (team.shooterIds?.length || 0) < 3;
  };

  const toggleTeamExpansion = async (teamId: string, shooterIds: string[]) => {
    const newExpanded = new Set(expandedTeams);
    
    if (expandedTeams.has(teamId)) {
      newExpanded.delete(teamId);
    } else {
      newExpanded.add(teamId);
      
      // Lade Schützen nur wenn noch nicht geladen
      if (!teamShooters.has(teamId) && shooterIds.length > 0) {
        setLoadingShooters(prev => new Set(prev).add(teamId));
        
        try {
          const shooterPromises = shooterIds.map(async (shooterId) => {
            const rwkShooterDoc = await getFirestoreDoc(doc(db, SHOOTERS_COLLECTION, shooterId));
            if (rwkShooterDoc.exists()) {
              return { id: rwkShooterDoc.id, ...rwkShooterDoc.data() } as Shooter;
            }
            
            try {
              const kmShooterDoc = await getFirestoreDoc(doc(db, 'km_shooters', shooterId));
              if (kmShooterDoc.exists()) {
                return { id: kmShooterDoc.id, ...kmShooterDoc.data() } as Shooter;
              }
            } catch (kmError) {
              // km_shooters nicht verfügbar
            }
            
            return { 
              id: shooterId, 
              name: `Schütze nicht gefunden (ID: ${shooterId.substring(0, 8)}...)`,
              firstName: 'Nicht',
              lastName: 'gefunden',
              gender: 'unknown',
              birthYear: null
            } as unknown as Shooter;
          });
          
          const shooters = await Promise.all(shooterPromises);
          setTeamShooters(prev => new Map(prev).set(teamId, shooters));
        } catch (error) {
          logError('Fehler beim Laden der Schützen:', error);
          toast({ title: "Fehler", description: "Schützen konnten nicht geladen werden.", variant: "destructive" });
        } finally {
          setLoadingShooters(prev => {
            const newSet = new Set(prev);
            newSet.delete(teamId);
            return newSet;
          });
        }
      }
    }
    
    setExpandedTeams(newExpanded);
  };

  if (loadingPermissions || isLoadingPageData) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-2">
          <h1 className="text-2xl font-semibold text-primary">Meine Mannschaften</h1>
           <p className="text-muted-foreground text-lg md:text-right">Verein: <Loader2 className="inline h-4 w-4 animate-spin" /> lädt...</p>
        </div>
        <div className="flex justify-center items-center py-12">
          <Loader2 className="h-12 w-12 animate-spin text-primary mr-3" />
          <p>Lade Vereinsdaten und Mannschaften...</p>
        </div>
      </div>
    );
  }

  if (initialLoadError) {
    return (
      <div className="p-6">
        <Card className="border-destructive bg-destructive/5">
          <CardHeader><CardTitle className="text-destructive flex items-center"><AlertTriangle className="mr-2 h-5 w-5" /> Basisdaten konnten nicht geladen werden</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">Bitte Internetverbindung prüfen und erneut versuchen. ({initialLoadError})</p>
            <Button type="button" onClick={() => fetchInitialData()}>Erneut versuchen</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (contextPermissionError) {
    return (
        <div className="p-6">
            <Card className="border-destructive bg-destructive/5">
                <CardHeader><CardTitle className="text-destructive flex items-center"><AlertTriangle className="mr-2 h-5 w-5" /> {contextPermissionError}</CardTitle></CardHeader>
                <CardContent><p>Bitte kontaktiere den Administrator.</p></CardContent>
            </Card>
        </div>
    );
  }

  if (!activeClubId) {
    return (
        <div className="space-y-6">
         <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <h1 className="text-2xl font-semibold text-primary">Meine Mannschaften</h1>
          </div>
        <Card className="border-amber-500 bg-amber-50/50">
            <CardHeader><CardTitle className="text-amber-700 flex items-center gap-2"><AlertTriangle />Kein Verein zugewiesen</CardTitle></CardHeader>
            <CardContent>
                <p>Deinem Konto ist kein Verein für die Mannschaftsverwaltung zugewiesen oder der Verein konnte nicht geladen werden. Bitte kontaktiere den Administrator.</p>
            </CardContent>
        </Card>
        </div>
     );
  }

  const currentSelectedSeasonName = allSeasons.find(s => s.id === selectedSeasonId)?.name;

  return (
    <div className="container mx-auto px-4 py-4 space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div className="flex items-center">
          <BackButton className="mr-2" fallbackHref="/verein/dashboard" />
          <h1 className="text-2xl font-semibold text-primary">Meine Mannschaften</h1>
          <HelpTooltip 
            text="Hier kannst du Mannschaften für deinen Verein anlegen und verwalten." 
            className="ml-2"
          />
        </div>
        {activeClubName && <p className="text-muted-foreground text-lg md:text-right">Verein: <span className="font-semibold text-primary">{activeClubName}</span></p>}
      </div>

      <div className="flex flex-col sm:flex-row items-end gap-3 mb-4 p-4 border rounded-md shadow-sm bg-card overflow-visible">
        <div className="flex-grow space-y-1.5 w-full sm:w-auto">
          <div className="flex items-center">
            <Label htmlFor="vvm-saison-select">Saison auswählen</Label>
            <HelpTooltip 
              text="Wähle die Saison aus, für die du Mannschaften anzeigen oder anlegen möchtest." 
              className="ml-2"
            />
          </div>
          <select
            id="vvm-saison-select"
            value={selectedSeasonId}
            onChange={(e) => { setSelectedSeasonId(e.target.value); setSelectedLeagueIdFilter(""); }}
            disabled={allSeasons.length === 0}
            className="w-full h-10 px-3 py-2 text-sm border border-input bg-background text-foreground rounded-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-white dark:border-gray-600 [&>option]:dark:bg-gray-800 [&>option]:dark:text-white"
          >
            <option value="" disabled>{allSeasons.length === 0 ? "Keine Saisons" : "Saison wählen"}</option>
            {allSeasons
                .filter(s => s && typeof s.id === 'string' && s.id.trim() !== "")
                .map(s => <option key={s.id} value={s.id}>{s.name} [{s.status}]</option>)}
          </select>
          {selectedSeasonId && (
            <div className="flex items-center gap-2 mt-1">
              <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                selectedSeasonStatus === 'Anmeldung möglich' ? 'bg-green-100 text-green-800' :
                selectedSeasonStatus === 'Laufend' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-600'
              }`}>
                {selectedSeasonStatus === 'Anmeldung möglich' ? '✅ Anmeldung möglich' :
                 selectedSeasonStatus === 'Laufend' ? '🟦 Laufend' : selectedSeasonStatus}
              </span>
            </div>
          )}
          <div className="flex flex-wrap gap-2 mt-1">
            <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded">✅ Anmeldung möglich = bearbeitbar</span>
            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded">🟦 Laufend = nur Anzeige (Kontakt: RWK-Leiter)</span>
          </div>
          {selectedSeasonStatus === 'Laufend' && (
            <p className="text-xs text-muted-foreground mt-1">
              Schützen ersetzen oder eine Mannschaft ändern? In der laufenden Saison macht das der RWK-Leiter. Bitte kurz per E-Mail melden:{' '}
              <a href="mailto:rwk-leiter-ksve@gmx.de" className="underline break-all">rwk-leiter-ksve@gmx.de</a>
            </p>
          )}
        </div>
        <div className="flex-grow space-y-1.5 w-full sm:w-auto">
          <div className="flex items-center">
            <Label htmlFor="vvm-liga-filter">Nach Liga filtern (Optional)</Label>
            <HelpTooltip 
              text="Filtere optional nach einer bestimmten Liga." 
              className="ml-2"
            />
          </div>
          <select
            id="vvm-liga-filter"
            value={selectedLeagueIdFilter}
            onChange={(e) => {
              // Wenn "Alle Ligen anzeigen" ausgewählt wurde, setze den Filter zurück
              setSelectedLeagueIdFilter(e.target.value === "ALL_LEAGUES" ? "" : e.target.value);
            }}
            disabled={!selectedSeasonId || isLoadingTeams || availableLeaguesForFilter.length === 0}
            className="w-full h-10 px-3 py-2 text-sm border border-input bg-background text-foreground rounded-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-white dark:border-gray-600 [&>option]:dark:bg-gray-800 [&>option]:dark:text-white"
          >
            <option value="" disabled>{!selectedSeasonId ? "Saison wählen" : (isLoadingTeams ? "Lade Ligen..." : (availableLeaguesForFilter.length === 0 ? "Keine Ligen für Verein/Saison" : "Liga wählen"))}</option>
            <option value="ALL_LEAGUES">Alle Ligen anzeigen</option>
            {availableLeaguesForFilter
                .filter(l => l && typeof l.id === 'string' && l.id.trim() !== "")
                .map(l => <option key={l.id} value={l.id}>{l.name}</option>)
            }
          </select>
        </div>
         {isVereinsvertreter && (
            <div className="flex flex-col gap-2">
              <Button
                  onClick={handleAddNewTeam}
                  disabled={!selectedSeasonId || isLoadingTeams || isSubmittingForm || !activeClubId || isReadOnly}
                  className="w-full sm:w-auto whitespace-nowrap bg-green-600 hover:bg-green-700 text-white font-medium"
                  size="default"
              >
                  <PlusCircle className="mr-2 h-5 w-5" /> Neue Mannschaft anlegen
              </Button>
              {isReadOnly && (
                <p className="text-xs text-amber-600 text-center sm:text-left">
                  ℹ️ Saison läuft – nur Anzeige möglich
                </p>
              )}
              {!isReadOnly && (!selectedSeasonId || !activeClubId) && (
                <p className="text-xs text-muted-foreground text-center sm:text-left">
                  {!activeClubId ? 'Verein fehlt' : 'Saison wählen'}
                </p>
              )}
            </div>
        )}
      </div>

      <Card className="shadow-md">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle>
                Mannschaften
                {currentSelectedSeasonName && ` (${currentSelectedSeasonName})`}
                {selectedLeagueIdFilter && ` / Liga: ${allLeagues.find(l => l.id === selectedLeagueIdFilter)?.name || 'Unbekannt'}`}
              </CardTitle>
              <CardDescription>
                {isVereinsvertreter
                  ? "Verwalte hier die Mannschaften deines Vereins."
                  : "Übersicht der Mannschaften deines Vereins."
                }
                {!selectedSeasonId && " Bitte wähle zuerst eine Saison."}
              </CardDescription>
            </div>
            {isReadOnly && selectedSeasonId && (
              <div className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                ℹ️ Saison läuft – nur Anzeige möglich
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isLoadingTeams && activeClubId && selectedSeasonId && <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="ml-2">Lade Mannschaften...</p></div>}
          {resultsCheckFailed && !isAdmin && activeClubId && selectedSeasonId && (
        <Alert variant="destructive" className="my-4">
          <AlertTriangle className="h-4 w-4" />
          <UiAlertDescription className="flex flex-col gap-2">
            <span>Die Prüfung, ob Ergebnisse vorliegen, ist fehlgeschlagen. Bearbeiten und Löschen ist vorsichtshalber gesperrt.</span>
            <Button type="button" size="sm" className="w-fit" onClick={() => checkTeamsWithResults()}>Erneut prüfen</Button>
          </UiAlertDescription>
        </Alert>
      )}
      {!isLoadingTeams && teamsLoadError && activeClubId && selectedSeasonId && (
        <Alert variant="destructive" className="my-4">
          <AlertTriangle className="h-4 w-4" />
          <UiAlertDescription className="flex flex-col gap-2">
            <span>Die Mannschaften konnten nicht geladen werden ({teamsLoadError}). Es handelt sich nicht um eine leere Liste.</span>
            <Button type="button" size="sm" className="w-fit" onClick={() => fetchTeamsForClubAndSeason()}>Erneut versuchen</Button>
          </UiAlertDescription>
        </Alert>
      )}
      {!isLoadingTeams && !teamsLoadError && teamsOfActiveClub.length === 0 && activeClubId && selectedSeasonId && (
            <div className="p-4 text-center text-muted-foreground bg-secondary/30 rounded-md">
              <AlertTriangle className="mx-auto h-8 w-8 text-primary/70 mb-2" />
              <p>{`Keine Mannschaften für die aktuelle Auswahl gefunden.`}</p>
              {isVereinsvertreter && <p className="text-sm mt-1">Klicke auf "Neue Mannschaft", um eine anzulegen.</p>}
            </div>
          )}
          {!isLoadingTeams && teamsOfActiveClub.length > 0 && activeClubId && selectedSeasonId && (
            <Table><TableHeader><TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Liga</TableHead>
                <TableHead className="text-center">Typ</TableHead>
                <TableHead className="text-center">AK</TableHead>
                <TableHead className="text-center hidden md:table-cell">Jahr</TableHead>
                <TableHead className="text-center">Schützen</TableHead>
                {isVereinsvertreter && <TableHead className="text-right">Aktionen</TableHead>}
            </TableRow></TableHeader>
            <TableBody>
                {teamsOfActiveClub.map((team) => (
                  <React.Fragment key={team.id}>
                    <TableRow>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleTeamExpansion(team.id, team.shooterIds || [])}
                            className="h-6 w-6 p-0"
                            disabled={!team.shooterIds?.length}
                          >
                            {expandedTeams.has(team.id) ? 
                              <ChevronDown className="h-4 w-4" /> : 
                              <ChevronRight className="h-4 w-4" />
                            }
                          </Button>
                          <span>{team.name}</span>
                          {istEinzel(team) && (
                            <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-medium whitespace-nowrap">
                              Einzel
                            </span>
                          )}
                        </div>
                      </TableCell>
                    <TableCell label="Liga" hideOnMobile>{getLeagueNameDisplay(team.leagueId)}</TableCell>
                    <TableCell label="Typ" className="text-center">
                      <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded font-medium">
                        {getLeagueTypeDisplay(team)}
                      </span>
                    </TableCell>
                    <TableCell label="AK" className="text-center">
                      {team.outOfCompetition ? (
                        <span className="text-xs bg-orange-100 text-orange-800 px-2 py-1 rounded font-medium">
                          AK
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">-</span>
                      )}
                    </TableCell>
                    <TableCell label="Jahr" hideOnMobile>{team.competitionYear}</TableCell>
                    <TableCell label="Schützen" className="text-center">
                      {(() => {
                        const availableShooters = (team.shooterIds || []).filter(shooterId => 
                          allClubShootersForDisplay.some(shooter => shooter.id === shooterId)
                        ).length;
                        return `${availableShooters} / ${MAX_SHOOTERS_PER_TEAM}`;
                      })()}
                    </TableCell>
                    {isVereinsvertreter && (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            onClick={() => handleEditTeam(team)} 
                            disabled={isSubmittingForm || isDeletingTeam || (!isAdmin && !isReadOnly && teamsWithResults.has(team.id))}
                            className={`h-8 w-8 hover:bg-primary/10 ${
                              (!isAdmin && !isReadOnly && teamsWithResults.has(team.id)) ? 'opacity-50 cursor-not-allowed' : ''
                            }`}
                            title={isReadOnly 
                              ? "🔒 Saison läuft – nur Kontaktdaten änderbar" 
                              : !isAdmin && teamsWithResults.has(team.id) 
                                ? "Bearbeitung gesperrt - Team hat Ergebnisse (nur Admin)" 
                                : "Mannschaft bearbeiten"
                            }
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <AlertDialog open={!!teamToDelete && teamToDelete.id === team.id} onOpenChange={(open) => { if (!open) setTeamToDelete(null);}}>
                            <AlertDialogTrigger asChild>
                                <Button 
                                  variant="ghost" 
                                  size="icon" 
                                  className={`h-8 w-8 text-destructive hover:text-destructive/80 hover:bg-destructive/10 ${
                                    isReadOnly || (!isAdmin && teamsWithResults.has(team.id)) ? 'opacity-50 cursor-not-allowed' : ''
                                  }`}
                                  onClick={() => handleDeleteConfirmation(team)} 
                                  disabled={isSubmittingForm || isDeletingTeam || isReadOnly || (!isAdmin && (!!team.leagueId || teamsWithResults.has(team.id)))}
                                  title={isReadOnly ? "Saison läuft – nur Anzeige möglich" : !isAdmin && team.leagueId 
                                    ? "Löschen gesperrt - Liga zugewiesen (nur Admin)" 
                                    : !isAdmin && teamsWithResults.has(team.id) 
                                      ? "Löschen gesperrt - Team hat Ergebnisse (nur Admin)" 
                                      : "Mannschaft löschen"
                                  }
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Mannschaft löschen?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Möchtest du "{teamToDelete?.name}" wirklich löschen? Dies entfernt auch die Zuordnung der Schützen zu dieser Mannschaft.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel onClick={() => setTeamToDelete(null)}>Abbrechen</AlertDialogCancel>
                                <AlertDialogAction 
                                  onClick={handleDeleteTeam} 
                                  disabled={isDeletingTeam} 
                                  className="bg-destructive hover:bg-destructive/90"
                                >
                                  {isDeletingTeam && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} 
                                  Löschen
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    )}
                    </TableRow>
                    {expandedTeams.has(team.id) && (
                      <TableRow>
                        <TableCell colSpan={isVereinsvertreter ? 7 : 6} className="bg-muted/30 p-4">
                          {loadingShooters.has(team.id) ? (
                            <div className="flex items-center justify-center py-4">
                              <Loader2 className="h-4 w-4 animate-spin mr-2" />
                              <span className="text-sm text-muted-foreground">Lade Schützen...</span>
                            </div>
                          ) : teamShooters.has(team.id) ? (
                            <div className="space-y-2">
                              <h4 className="font-medium text-sm">Gemeldete Schützen ({teamShooters.get(team.id)?.length || 0}):</h4>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                {teamShooters.get(team.id)?.map((shooter) => (
                                  <div key={shooter.id} className={`flex items-center gap-2 p-2 rounded border ${
                                    shooter.name?.includes('nicht gefunden') ? 'bg-red-50 border-red-200' : 'bg-background'
                                  }`}>
                                    <div className="text-sm">
                                      <div className={`font-medium ${
                                        shooter.name?.includes('nicht gefunden') ? 'text-red-600' : ''
                                      }`}>
                                        {shooter.firstName && shooter.lastName ? `${shooter.firstName} ${shooter.lastName}` : shooter.name}
                                      </div>
                                      <div className="text-xs text-muted-foreground">
                                        {formatGender(shooter.gender)} • {shooter.birthYear || 'Jg. N/A'}
                                      </div>
                                    </div>
                                  </div>
                                )) || []}
                              </div>
                            </div>
                          ) : (
                            <div className="text-sm text-muted-foreground text-center py-4">
                              Keine Schützen zugeordnet
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))}
            </TableBody></Table>
          )}
           {!activeClubId && !loadingPermissions && !contextPermissionError &&(
                <div className="p-4 text-center text-muted-foreground bg-amber-50/50 rounded-md border border-amber-300">
                    <AlertTriangle className="mx-auto h-8 w-8 text-amber-600 mb-2" />
                    <p>Deinem Konto ist kein Verein für die Mannschaftsverwaltung zugewiesen oder der Verein konnte nicht geladen werden. Bitte kontaktiere den Administrator.</p>
                </div>
            )}
           {!selectedSeasonId && activeClubId && !loadingPermissions && !contextPermissionError &&(
                <div className="p-4 text-center text-muted-foreground bg-blue-50/50 rounded-md border border-blue-300">
                    <InfoIcon className="mx-auto h-8 w-8 text-blue-600 mb-2" />
                    <p>Bitte wähle eine Saison aus, um Mannschaften anzuzeigen oder anzulegen.</p>
                </div>
            )}
        </CardContent>
      </Card>

      {isFormOpen && currentTeam && activeClubId && isVereinsvertreter && (
        <GlobalResponsiveDialog 
          open={isFormOpen} 
          onOpenChange={(open) => { 
            if (!open) {
              setCurrentTeam(null); 
              setSelectedShooterIdsInForm([]); 
              setPersistedShooterIdsForTeam([]); 
              setAllClubShootersForDialog([]);
              setTeamStrength("");
              setSuggestedTeamName("");
              setShooterSearchQuery("");
            } 
            setIsFormOpen(open); 
          }}
          title={formMode === 'new' ? 'Neue Mannschaft anlegen' : 'Mannschaft bearbeiten'}
          description={`Für Verein: ${activeClubName || 'Unbekannt'}. Saison: ${allSeasons.find(s => s.id === (formMode === 'new' ? selectedSeasonId : currentTeam?.seasonId ))?.name || 'Saison wählen'}`}
          size="lg"
          footer={
            <div className="flex flex-col sm:flex-row gap-2 w-full">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => { 
                  setIsFormOpen(false); 
                  setCurrentTeam(null); 
                  setSelectedShooterIdsInForm([]); 
                  setPersistedShooterIdsForTeam([]); 
                  setAllClubShootersForDialog([]); 
                }}
                className="flex-1 sm:flex-none"
              >
                Abbrechen
              </Button>
              {isVereinsvertreter && (
                <Button 
                  type="button"
                  onClick={() => {
                    const form = document.getElementById('team-form') as HTMLFormElement;
                    if (form) form.requestSubmit();
                  }}
                  disabled={isSubmittingForm || isLoadingDialogData || (!!dialogLoadError && !(isReadOnly && !isAdmin))}
                  className="flex-1 sm:flex-none"
                >
                  {isSubmittingForm && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {isLoadingDialogData && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Speichern
                </Button>
              )}
            </div>
          }
        >
          <form id="team-form" onSubmit={handleSubmitTeamForm}>
            <div className="space-y-4">
                <Alert variant="default" className="mb-4 bg-blue-50 border-blue-300 text-blue-700">
                    <InfoIcon className="h-4 w-4 text-blue-600" />
                    <UiAlertDescription>
                        {isReadOnly && !isAdmin
                          ? "🔒 Saison läuft – nur Kontaktdaten des Mannschaftsführers können geändert werden."
                          : "So legst du eine Mannschaft an: 1. Disziplin wählen (Luftgewehr Auflage, Luftgewehr Freihand oder Luftpistole). 2. Die Mannschaftsstärke (I, II, III …) wird automatisch vorgeschlagen – WICHTIG: Sie zählt PRO DISZIPLIN getrennt. Beispiel: erste Freihand-Mannschaft = I, erste Auflage-Mannschaft ebenfalls = I. Der Name wird automatisch gebildet; die Ligazuweisung erfolgt durch den Rundenwettkampfleiter."
                        }
                    </UiAlertDescription>
                </Alert>

                 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
                    <div className="space-y-1.5">
                        <div className="flex items-center">
                          <Label htmlFor="vvm-teamDisciplineDialog">1. Disziplin</Label>
                          <HelpTooltip 
                            text="Wähle zuerst die Disziplin. Danach wird die passende Mannschaftsstärke automatisch vorgeschlagen." 
                            className="ml-2"
                          />
                        </div>
                        <NativeSelect
                          value={currentTeam?.leagueType || ""}
                          onValueChange={handleDisciplineChange}
                          required
                          placeholder="Disziplin wählen"
                          disabled={isReadOnly && !isAdmin}
                          options={[
                            { value: "KKG", label: "Kleinkaliber Gewehr" },
                            { value: "KKP", label: "Kleinkaliber Pistole" },
                            { value: "LGA", label: "Luftgewehr Auflage" },
                            { value: "LGS", label: "Luftgewehr Stehend (Freihand)" },
                            { value: "LP", label: "Luftpistole" }
                          ]}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <div className="flex items-center">
                          <Label htmlFor="vvm-teamStrengthDialog">2. Mannschaftsstärke (pro Disziplin)</Label>
                          <HelpTooltip 
                            text="Zählt getrennt je Disziplin: Deine erste Freihand-Mannschaft ist I, deine erste Auflage-Mannschaft ebenfalls I. Der Vorschlag richtet sich nach deinen bereits gemeldeten Mannschaften dieser Disziplin." 
                            className="ml-2"
                          />
                        </div>
                        <NativeSelect
                          value={teamStrength}
                          onValueChange={handleTeamStrengthChange}
                          placeholder={currentTeam?.leagueType ? "Mannschaftsstärke wählen" : "Zuerst Disziplin wählen"}
                          disabled={(isReadOnly && !isAdmin) || !currentTeam?.leagueType}
                          options={[
                            { value: "I", label: "I (Erste Mannschaft)" },
                            { value: "II", label: "II (Zweite Mannschaft)" },
                            { value: "III", label: "III (Dritte Mannschaft)" },
                            { value: "IV", label: "IV (Vierte Mannschaft)" },
                            { value: "V", label: "V (Fünfte Mannschaft)" },
                            { value: "Einzel", label: "Einzel (Einzelstarter)" }
                          ]}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <div className="flex items-center">
                          <Label htmlFor="vvm-teamOutOfCompetitionDialog">Außer Konkurrenz</Label>
                          <HelpTooltip 
                            text="Mannschaften außer Konkurrenz nehmen am Wettkampf teil, werden aber nicht in der Tabelle gewertet." 
                            className="ml-2"
                          />
                        </div>
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id="vvm-teamOutOfCompetitionDialog"
                            checked={currentTeam?.outOfCompetition || false}
                            onCheckedChange={(checked) => setCurrentTeam(prev => prev ? {...prev, outOfCompetition: !!checked} : null)}
                            disabled={isReadOnly && !isAdmin}
                          />
                          <Label htmlFor="vvm-teamOutOfCompetitionDialog" className="text-sm font-normal">
                            Diese Mannschaft außer Konkurrenz melden
                          </Label>
                        </div>
                        {currentTeam?.outOfCompetition && (
                          <div className="mt-2">
                            <Label htmlFor="vvm-teamOutOfCompetitionReasonDialog" className="text-sm">Grund (optional)</Label>
                            <Input
                              id="vvm-teamOutOfCompetitionReasonDialog"
                              value={currentTeam?.outOfCompetitionReason || ''}
                              onChange={(e) => setCurrentTeam(prev => prev ? {...prev, outOfCompetitionReason: e.target.value} : null)}
                              placeholder="z.B. Nachwuchsmannschaft, Gastmannschaft"
                              className="mt-1"
                              disabled={isReadOnly && !isAdmin}
                            />
                          </div>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="vvm-teamClubDialog">Verein (Zugewiesen)</Label>
                        <Input id="vvm-teamClubDialog" value={activeClubName || ''} disabled className="bg-muted/50" />
                    </div>
                </div>
                
                <div className="space-y-1.5 mt-3">
                    <div className="flex items-center">
                      <Label htmlFor="vvm-teamNameDialog">Name der Mannschaft</Label>
                      <HelpTooltip 
                        text="Der Name wird automatisch aus dem Vereinsnamen und der Mannschaftsstärke generiert, kann aber angepasst werden." 
                        className="ml-2"
                      />
                    </div>
                    <Input 
                      id="vvm-teamNameDialog" 
                      value={currentTeam?.name || ''} 
                      onChange={(e) => handleFormInputChange('name', e.target.value)} 
                      placeholder={suggestedTeamName || "Wird automatisch generiert nach Auswahl der Mannschaftsstärke"}
                      required
                      disabled={isReadOnly && !isAdmin}
                    />
                    {suggestedTeamName && formMode === 'new' && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Vorschlag basierend auf Verein und Mannschaftsstärke. Du kannst den Namen bei Bedarf anpassen.
                      </p>
                    )}
                </div>
                
                <div className="space-y-1.5 mt-3">
                    <Label htmlFor="vvm-teamLeagueDialogDisplay">Zugewiesene Liga (durch Admin)</Label>
                    <Input 
                        id="vvm-teamLeagueDialogDisplay" 
                        value={getLeagueNameDisplay(currentTeam.leagueId)} 
                        disabled 
                        className="bg-muted/50" 
                    />
                </div>

                <div className="pt-4 border-t mt-4">
                    <Label className="text-md font-medium text-accent">Kontaktdaten Mannschaftsführer (Optional)</Label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4 mt-2">
                        <div className="space-y-1.5"><Label htmlFor="vvm-captainNameDialog">Name MF</Label><Input id="vvm-captainNameDialog" value={currentTeam.captainName || ''} onChange={(e) => handleFormInputChange('captainName', e.target.value)} /></div>
                        <div className="space-y-1.5"><Label htmlFor="vvm-captainEmailDialog">E-Mail MF</Label><Input id="vvm-captainEmailDialog" type="email" value={currentTeam.captainEmail || ''} onChange={(e) => handleFormInputChange('captainEmail', e.target.value)} /></div>
                        <div className="space-y-1.5"><Label htmlFor="vvm-captainPhoneDialog">Telefon MF</Label><Input id="vvm-captainPhoneDialog" type="tel" value={currentTeam.captainPhone || ''} onChange={(e) => handleFormInputChange('captainPhone', e.target.value)} /></div>
                    </div>
                </div>
                
                <div className="space-y-2 pt-4 border-t mt-4">
                  <div className="flex justify-between items-center mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <Label className="text-base font-medium">Schützen für diese Mannschaft auswählen ({allClubShootersForDialog.length} gefunden)</Label>
                      <HelpTooltip text="Hier stehen alle Mitglieder deines Vereins. Ausgegraut ist, wer in diesem Jahr schon in einer Mannschaft deines Vereins mit derselben Disziplin steht. Ein gelber Hinweis ⚠ heißt: Die Person ist auch in einem anderen Verein Mitglied und schießt dort in dieser Disziplin schon. Du kannst sie trotzdem auswählen." />
                    </div>
                    <span className="text-sm text-muted-foreground">{selectedShooterIdsInForm.length} / {MAX_SHOOTERS_PER_TEAM} ausgewählt</span>
                  </div>
                  
                  {/* Anzeige der bereits ausgewählten Schützen */}
                  {selectedShooterIdsInForm.length > 0 && (
                    <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-md">
                      <h4 className="text-sm font-medium text-blue-800 mb-2">Bereits ausgewählte Schützen ({selectedShooterIdsInForm.length}):</h4>
                      <div className="flex flex-wrap gap-2">
                        {selectedShooterIdsInForm.map(shooterId => {
                          const shooter = allClubShootersForDialog.find(s => s.id === shooterId);
                          return (
                            <div key={shooterId} className="flex items-center gap-1 bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs">
                              <span>{shooter
                                ? (shooter.firstName && shooter.lastName ? `${shooter.firstName} ${shooter.lastName}` : shooter.name)
                                : (isLoadingDialogData || dialogLoadError
                                    ? 'Schütze (wird geladen)'
                                    : `Schütze nicht im Verein gefunden (${shooterId.slice(0, 6)}…)`)}</span>
                              <button
                                type="button"
                                onClick={() => handleShooterSelectionChange(shooterId, false)}
                                className="ml-1 text-blue-600 hover:text-blue-800"
                                disabled={isSubmittingForm || isLoadingDialogData}
                              >
                                ×
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  
                  {doppelstartFehler && (
                    <p className="mb-2 text-xs text-muted-foreground flex items-center gap-1">
                      Doppelstart-Prüfung gerade nicht möglich, Speichern geht trotzdem.
                      <HelpTooltip text="Die App prüft im Hintergrund, ob Doppelmitglieder in einem anderen Verein schon in derselben Disziplin starten. Das hat gerade nicht geklappt, zum Beispiel wegen der Verbindung. Öffne die Mannschaft später noch einmal, dann wird erneut geprüft." />
                    </p>
                  )}
                  <div className="mb-2">
                    <Input
                      type="search"
                      placeholder="Schützen suchen..."
                      value={shooterSearchQuery}
                      onChange={(e) => setShooterSearchQuery(e.target.value)}
                      className="w-full"
                    />
                  </div>
                  
                  {dialogLoadError && !isLoadingDialogData ? (
                     <div className="flex flex-col items-center justify-center gap-2 p-4 h-40 border border-destructive rounded-md bg-destructive/5 text-sm text-center">
                       <p className="text-destructive">Schützen und Mannschaften konnten nicht geladen werden. Speichern ist gesperrt.</p>
                       <Button type="button" size="sm" onClick={() => fetchDialogData()}>Erneut laden</Button>
                     </div>
                  ) : isLoadingDialogData ? (
                     <div className="flex items-center justify-center p-4 h-40 border rounded-md bg-muted/30">
                       <Loader2 className="h-6 w-6 animate-spin text-primary" />
                       <p className="ml-2">Lade Schützen...</p>
                     </div>
                  ) : allClubShootersForDialog.length > 0 ? (
                      <ScrollArea className="h-40 rounded-md border p-3 bg-background">
                        <div className="space-y-1">
                          {allClubShootersForDialog
                            .filter(shooter => {
                              if (!shooter || !shooter.name) return false;
                              if (!shooterSearchQuery.trim()) return true;
                              const searchTerm = shooterSearchQuery.toLowerCase();
                              const fullName = `${shooter.firstName || ''} ${shooter.lastName || shooter.name || ''}`.toLowerCase();
                              const reverseName = `${shooter.lastName || ''} ${shooter.firstName || ''}`.toLowerCase();
                              return fullName.includes(searchTerm) || reverseName.includes(searchTerm) || (shooter.name || '').toLowerCase().includes(searchTerm);
                            })
                            .map(shooter => {
                              if (!shooter || !shooter.id) return null; 
                              const isSelected = selectedShooterIdsInForm.includes(shooter.id);
                              
                              let isDisabledByMax = !isSelected && selectedShooterIdsInForm.length >= MAX_SHOOTERS_PER_TEAM;
                              let isDisabledByDisciplineConflict = false;
                              let disableReason = "";
                              
                              const teamBeingEdited = currentTeam;
                              const teamLeagueData = teamBeingEdited?.leagueId ? allLeagues.find(l => l.id === teamBeingEdited.leagueId) : null;
                              const currentTeamCompYearForValidation = teamBeingEdited?.competitionYear || allSeasons.find(s => s.id === selectedSeasonId)?.competitionYear;

                              if (!isSelected && teamLeagueData && currentTeamCompYearForValidation !== undefined) {
                                if (formMode === 'new' || !persistedShooterIdsForTeam.includes(shooter.id)) { 
                                  let assignedToSameDisciplineInYear = false;
                                  (shooter.teamIds || []).forEach(assignedTeamId => {
                                    if (formMode === 'edit' && teamBeingEdited?.id === assignedTeamId) return; 
                                    
                                    const assignedTeamInfo = allTeamsForValidation.find(t => t.id === assignedTeamId);
                                    if (assignedTeamInfo?.leagueCompetitionYear === currentTeamCompYearForValidation) { 
                                      // Prüfe auf exakte Disziplin, nicht Kategorie - LGS und LGA sind verschiedene Disziplinen!
                                      if (assignedTeamInfo.leagueType && assignedTeamInfo.leagueType === teamLeagueData.type) {
                                        assignedToSameDisciplineInYear = true;
                                      }
                                    }
                                  });
                                  if (assignedToSameDisciplineInYear) {
                                    isDisabledByDisciplineConflict = true;
                                    disableReason = `(bereits in ${teamLeagueData.type}-Team ${currentTeamCompYearForValidation})`;
                                  }
                                }
                              }
                              if (isDisabledByMax && !isDisabledByDisciplineConflict) disableReason = "(Max. Schützen erreicht)";
                              
                              const finalIsDisabled = isDisabledByMax || isLoadingDialogData || isDisabledByDisciplineConflict;
                              // Doppelmitglied, das in dieser Disziplin schon für einen anderen Verein startet (nur Hinweis)
                              const fremdeStarts = (doppelstarts[shooter.id] || []).filter(t => !teamLeagueData?.type || !t.leagueType || t.leagueType === teamLeagueData.type);
                              return (
                                <div key={shooter.id} className="flex items-center space-x-3 p-1.5 hover:bg-muted/50 rounded-md">
                                  <Checkbox
                                    id={`vvm-team-shooter-assign-${shooter.id}`}
                                    checked={isSelected}
                                    onCheckedChange={(checkedState) => handleShooterSelectionChange(shooter.id, !!checkedState)}
                                    disabled={finalIsDisabled}
                                  />
                                  <Label htmlFor={`vvm-team-shooter-assign-${shooter.id}`} className={`font-normal cursor-pointer flex-grow ${finalIsDisabled ? 'opacity-50 cursor-not-allowed' : '' } ${isSelected ? 'text-primary font-medium' : ''}`}>
                                    <div>
                                      {shooter.title && <span className="text-xs text-gray-500">{shooter.title} </span>}
                                      <span>{(shooter.firstName || '') + ' ' + (shooter.lastName || shooter.name || '')}</span>
                                      {isSelected && ' ✓'}
                                    </div>
                                    <span className='text-xs text-muted-foreground block'>(Schnitt Vorjahr: folgt)</span>
                                    {finalIsDisabled && disableReason && (
                                      <span className="text-xs text-destructive ml-1 inline-flex items-center gap-1">
                                        {disableReason}
                                        <HelpTooltip
                                          iconClassName="h-3.5 w-3.5"
                                          text={isDisabledByDisciplineConflict
                                            ? 'Ein Schütze darf pro Jahr und Disziplin nur in einer Mannschaft deines Vereins stehen. Nimm ihn erst aus der anderen Mannschaft heraus, wenn er wechseln soll.'
                                            : `Eine Mannschaft hat höchstens ${MAX_SHOOTERS_PER_TEAM} Schützen. Entferne oben erst einen Schützen, um einen anderen auszuwählen.`}
                                        />
                                      </span>
                                    )}
                                    {fremdeStarts.length > 0 && (
                                      <span className="text-xs text-amber-700 dark:text-amber-400 mt-0.5 flex items-start gap-1">
                                        <span>⚠ {fremdeStarts[0].sicher ? 'Startet' : 'Startet vermutlich'} schon für {fremdeStarts.map(t => `${t.verein} (${t.mannschaft})`).join(', ')}</span>
                                        <HelpTooltip
                                          iconClassName="h-3.5 w-3.5 text-amber-700 dark:text-amber-400"
                                          text={`Diese Person ist auch in einem anderen Verein Mitglied und steht dort in diesem Jahr schon in einer ${teamLeagueData?.type || ''}-Mannschaft. Nach RWK-Ordnung §7 darf ein Schütze pro Disziplin nur für einen Verein starten, ein Doppelstart wird außer Konkurrenz gewertet. ${fremdeStarts[0].sicher ? 'Erkannt über die Mitglieds- bzw. Verbandsnummer.' : 'Erkannt über gleichen Namen und Jahrgang. Es kann auch eine andere Person sein.'} Du kannst trotzdem speichern, kläre es bitte mit dem RWK-Leiter.`}
                                        />
                                      </span>
                                    )}
                                  </Label>
                                </div>
                              );
                            })
                          }
                        </div>
                      </ScrollArea>
                  ) : (
                    <div className="text-sm text-muted-foreground p-4 h-40 border rounded-md flex items-center justify-center bg-muted/30">
                      <p>
                        {shooterSearchQuery.trim() && allClubShootersForDialog.length > 0 
                          ? `Keine Schützen gefunden, die "${shooterSearchQuery}" enthalten.` 
                          : (activeClubId) 
                            ? `Keine Schützen für '${activeClubName || 'diesen Verein'}' verfügbar oder alle für diese Kriterien bereits zugewiesen/ungeeignet.` 
                            : 'Verein nicht aktiv.'
                        }
                      </p>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 pt-3">
                    <div className="space-y-1.5"> 
                        <Label htmlFor="vvm-teamSeasonDialogDisplay">Saison (Zugewiesen)</Label>
                        <Input id="vvm-teamSeasonDialogDisplay" value={allSeasons.find(s => s.id === (formMode === 'new' ? selectedSeasonId : currentTeam?.seasonId))?.name || ''} disabled className="bg-muted/50" />
                    </div>
                     <div className="space-y-1.5">
                        <Label htmlFor="vvm-teamCompYearDialog">Wettkampfjahr</Label>
                        <Input id="vvm-teamCompYearDialog" value={currentTeam?.competitionYear?.toString() || allSeasons.find(s => s.id === selectedSeasonId)?.competitionYear?.toString() || ''} disabled className="bg-muted/50" />
                    </div>
                </div>
            </div>
          </form>
        </GlobalResponsiveDialog>
      )}
    </div>
  );
}

