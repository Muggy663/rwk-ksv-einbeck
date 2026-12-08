// src/components/handzettel/HandzettelGenerator.tsx
"use client";
import React, { useState, useEffect } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FileText, Printer, BarChart3, ArrowLeft, FileDown, Loader2 } from 'lucide-react';
import { BackButton } from '@/components/ui/back-button';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase/config';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { getSeasonSpecificScoresCollection } from '@/lib/utils/collection-names';
import { exportHandzettelPdf } from '@/lib/utils/handzettel-export';
import type { Season, League, Team } from '@/types/rwk';
import { useAuth } from '@/hooks/use-auth';
import Link from 'next/link';

// Team angereichert mit aufgelösten Schützen-Objekten (zur Laufzeit in loadTeams befüllt)
type TeamWithShooters = Team & {
  shooters?: Array<{ id: string; name: string; [key: string]: unknown }>;
};

interface HandzettelGeneratorProps {
  showContactData: boolean;
  showGesamtTab?: boolean;
  backButtonHref?: string;
}

export function HandzettelGenerator({ 
  showContactData, 
  showGesamtTab = false,
  backButtonHref = "/dokumente"
}: HandzettelGeneratorProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  // Kontaktdaten nur zeigen, wenn die Route sie erlaubt (showContactData) UND
  // der Nutzer tatsächlich eingeloggt ist. So kann kein Nicht-Angemeldeter
  // (auch nicht durch direktes Aufrufen) an die Mannschaftsführer-Kontakte.
  const darfKontaktZeigen = showContactData && !!user;
  
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'durchgang' | 'gesamt'>('durchgang');
  
  const [selectedDurchgang, setSelectedDurchgang] = useState<number>(1);
  const [wettkampfData, setWettkampfData] = useState({
    datum: '',
    uhrzeit: '19:00',
    ort: ''
  });
  
  const [teams, setTeams] = useState<TeamWithShooters[]>([]);
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  const [loadResults, setLoadResults] = useState(false);
  const [results, setResults] = useState<any>({});
  const [isExporting, setIsExporting] = useState(false);
  // Ladefehler: Es wird nie mit leerer Schützenliste oder ohne Ergebnisse gedruckt
  const [datenFehler, setDatenFehler] = useState<string | null>(null);
  const [neuLadenZaehler, setNeuLadenZaehler] = useState(0);

  useEffect(() => {
    const loadData = async () => {
      try {
        setDatenFehler(null);
        const seasonsQuery = query(
          collection(db, 'seasons'),
          where('status', '==', 'Laufend'),
          orderBy('competitionYear', 'desc')
        );
        const seasonsSnapshot = await getDocsRobust(seasonsQuery);
        const seasonsData = seasonsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as Season));
        setSeasons(seasonsData.filter(s => s.id && s.id.trim() !== ''));

        const leaguesQuery = query(
          collection(db, 'rwk_leagues'),
          orderBy('order', 'asc')
        );
        const leaguesSnapshot = await getDocsRobust(leaguesQuery);
        const leaguesData = leaguesSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as League));
        setLeagues(leaguesData.filter(l => l.id && l.id.trim() !== ''));
        
        if (seasonsData.length > 0 && !selectedSeasonId) {
          setSelectedSeasonId(seasonsData[0].id);
        }
      } catch (error) {
        logError('Fehler beim Laden der Daten:', error);
        setDatenFehler('Saisons und Ligen konnten nicht geladen werden.');
        toast({
          title: 'Fehler',
          description: 'Daten konnten nicht geladen werden.',
          variant: 'destructive'
        });
      }
    };

    loadData();
  }, [toast, neuLadenZaehler]);

  useEffect(() => {
    // Veraltete Antworten bei schnellem Wechsel von Saison/Liga verwerfen
    let abgebrochen = false;
    const loadTeams = async () => {
      if (!selectedSeasonId || !selectedLeagueId) return;
      
      setIsLoadingTeams(true);
      setDatenFehler(null);
      try {
        const teamsQuery = query(
          collection(db, 'rwk_teams'),
          where('seasonId', '==', selectedSeasonId),
          where('leagueId', '==', selectedLeagueId),
          orderBy('name', 'asc')
        );
        
        const teamsSnapshot = await getDocsRobust(teamsQuery);
        const teamsData = teamsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as Team));
        
        const shootersQuery = query(
          collection(db, 'shooters'),
          orderBy('name', 'asc')
        );
        const shootersSnapshot = await getDocsRobust(shootersQuery);
        if (abgebrochen) return;
        const shootersData = shootersSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        const shooterMap = new Map();
        shootersData.forEach(shooter => {
          shooterMap.set(shooter.id, shooter);
        });
        
        const teamsWithShooters = teamsData.map(team => {
          // Aktuelle Felder bevorzugen, Legacy (teamLeader*) als Fallback für Altdaten.
          const name = team.captainName || team.teamLeader || '';
          const phone = team.captainPhone || team.teamLeaderPhone || '';
          const email = team.captainEmail || team.teamLeaderEmail || '';
          return {
            ...team,
            shooters: (team.shooterIds || []).map(id => shooterMap.get(id)).filter(Boolean),
            // Nur für eingeloggte Nutzer die echten Kontaktdaten; sonst neutraler Platzhalter.
            captainName: darfKontaktZeigen ? name : (name ? 'Mannschaftsführer' : ''),
            captainPhone: darfKontaktZeigen ? phone : '',
            captainEmail: darfKontaktZeigen ? email : ''
          };
        });
        
        setTeams(teamsWithShooters);
        
      } catch (error) {
        if (abgebrochen) return;
        logError('Fehler beim Laden der Teams:', error);
        // Keine leere Schützenliste drucken: Liste leeren und Drucken sperren
        setTeams([]);
        setDatenFehler('Mannschaften und Schützen konnten nicht geladen werden.');
        toast({
          title: 'Fehler',
          description: 'Teams konnten nicht geladen werden.',
          variant: 'destructive'
        });
      } finally {
        if (!abgebrochen) setIsLoadingTeams(false);
      }
    };
    
    loadTeams();
    return () => { abgebrochen = true; };
  }, [selectedSeasonId, selectedLeagueId, darfKontaktZeigen, toast, neuLadenZaehler]);

  const loadExistingResults = async () => {
    if (!selectedSeasonId || !selectedLeagueId) return;
    
    try {
      setDatenFehler(null);
      // Bestimme die Disziplin aus der Liga
      const selectedLeague = leagues.find(l => l.id === selectedLeagueId);
      const discipline = selectedLeague?.type || 'KKG';
      const season = seasons.find(s => s.id === selectedSeasonId);
      const year = season?.competitionYear || new Date().getFullYear();
      
      const collectionName = getSeasonSpecificScoresCollection(year, discipline);
      const resultsQuery = query(
        collection(db, collectionName),
        where('seasonId', '==', selectedSeasonId),
        where('leagueId', '==', selectedLeagueId)
      );
      
      const resultsSnapshot = await getDocsRobust(resultsQuery);
      const resultsData: Record<string, string | number> = {};
      
      resultsSnapshot.docs.forEach(doc => {
        const data = doc.data();
        const key = `${data.teamId}-${data.shooterId}-${data.durchgang}`;
        // 0 Ringe ist ein gültiges Ergebnis und darf nicht verloren gehen
        resultsData[key] = typeof data.totalRinge === 'number' ? data.totalRinge : '';
      });
      
      setResults(resultsData);
    } catch (error) {
      logError('Fehler beim Laden der Ergebnisse:', error);
      setDatenFehler('Ergebnisse konnten nicht geladen werden.');
    }
  };

  useEffect(() => {
    if (loadResults && selectedSeasonId && selectedLeagueId) {
      loadExistingResults();
    }
  }, [selectedSeasonId, selectedLeagueId, loadResults]);

  const availableLeagues = leagues.filter(league => 
    !selectedSeasonId || league.seasonId === selectedSeasonId
  );

  const printStyles = `
    @page { size: A4 portrait; margin: 8mm; }
    @media print { 
      * { color: black !important; background: white !important; }
      body { margin: 0; padding: 0; font-family: Arial, sans-serif; font-size: 11px; }
      .print-area { width: 100% !important; height: 100% !important; transform: none !important; }
      table { width: 100% !important; font-size: 10px !important; }
      th, td { font-size: 10px !important; padding: 4px !important; height: 28px !important; }
      .bg-yellow-100 { background-color: #fef3c7 !important; }
    }
    body { margin: 0; padding: 0; font-family: Arial, sans-serif; font-size: 12px; height: 100vh; }
    .print-area { width: 210mm; height: 297mm; display: flex; flex-direction: column; transform: scale(1); transform-origin: top left; }
    table { border-collapse: collapse; width: 100%; flex: 1; }
    th, td { border: 1px solid black; padding: 4px; text-align: left; }
    .bg-yellow-100 { background-color: #fef3c7; }
    .border { border: 1px solid black; }
    .font-bold { font-weight: bold; }
    .text-center { text-align: center; }
    .text-xs { font-size: 10px; }
    .italic { font-style: italic; }
    .grid { display: grid; }
    .grid-cols-4 { grid-template-columns: repeat(4, 1fr); }
    .gap-4 { gap: 16px; }
    .mb-4 { margin-bottom: 16px; }
    .p-2 { padding: 8px; }
    .flex { display: flex; }
    .justify-between { justify-content: space-between; }
    .items-start { align-items: flex-start; }
    .flex-1 { flex: 1; }
    .flex-shrink-0 { flex-shrink: 0; }
    .flex-col { flex-direction: column; }
  `;

  const isMobile = () => {
    if (typeof window === 'undefined') return false;
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || 
           window.innerWidth <= 768;
  };

  const printDurchgang = async () => {
    const printContent = document.querySelector('.print-area');
    if (!printContent) return;

    if (isMobile()) {
      // Mobile: Direct print with better styles
      const allElements = document.querySelectorAll<HTMLElement>('*');
      const printArea = document.querySelector<HTMLElement>('.print-area');
      
      // Hide all elements except print area
      allElements.forEach(el => {
        if (!printArea?.contains(el) && el !== printArea) {
          el.style.display = 'none';
        }
      });
      
      // Show and style print area
      if (printArea) {
        printArea.style.display = 'block';
        printArea.style.position = 'fixed';
        printArea.style.top = '0';
        printArea.style.left = '0';
        printArea.style.width = '100vw';
        printArea.style.height = '100vh';
        printArea.style.backgroundColor = 'white';
        printArea.style.zIndex = '9999';
        printArea.style.transform = 'none';
        printArea.style.fontSize = '12px';
      }
      
      // Trigger print
      setTimeout(() => {
        window.print();
        
        // Restore original styles after print
        setTimeout(() => {
          allElements.forEach(el => {
            el.style.display = '';
          });
          if (printArea) {
            printArea.style.position = '';
            printArea.style.top = '';
            printArea.style.left = '';
            printArea.style.width = '';
            printArea.style.height = '';
            printArea.style.backgroundColor = '';
            printArea.style.zIndex = '';
            printArea.style.transform = '';
            printArea.style.fontSize = '';
          }
        }, 1000);
      }, 100);
    } else {
      // Desktop: Use iframe method
      const iframe = document.createElement('iframe');
      iframe.style.position = 'absolute';
      iframe.style.left = '-9999px';
      iframe.style.width = '1px';
      iframe.style.height = '1px';
      document.body.appendChild(iframe);
      
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      iframeDoc?.write(`
        <html>
          <head>
            <title>Meldebogen</title>
            <style>${printStyles}</style>
          </head>
          <body>${printContent.innerHTML}</body>
        </html>
      `);
      iframeDoc?.close();
      
      setTimeout(() => {
        iframe.contentWindow?.print();
        setTimeout(() => {
          document.body.removeChild(iframe);
        }, 1000);
      }, 500);
    }
  };

  // Erzeugt ein echtes PDF (funktioniert in Browser UND nativer App) – im
  // Gegensatz zu printDurchgang(), dessen window.print() in der WebView
  // wirkungslos ist.
  const exportPdf = async () => {
    const season = seasons.find(s => s.id === selectedSeasonId);
    const league = availableLeagues.find(l => l.id === selectedLeagueId);
    if (!season || !league) {
      toast({ title: 'Bitte Saison und Liga wählen', variant: 'destructive' });
      return;
    }
    setIsExporting(true);
    try {
      const sortedTeams = [...teams].sort((a, b) => a.name.localeCompare(b.name));
      await exportHandzettelPdf({
        saison: season.name,
        liga: league.name,
        durchgang: selectedDurchgang,
        datum: wettkampfData.datum ? new Date(wettkampfData.datum).toLocaleDateString('de-DE') : '',
        uhrzeit: wettkampfData.uhrzeit,
        ort: wettkampfData.ort,
        teams: sortedTeams.map(team => ({
          verein: team.name,
          schuetzen: ((team.shooters || []).map((s: any) => ({
            name: (s.firstName && s.lastName) ? `${s.firstName} ${s.lastName}` : (s.name || ''),
          }))),
        })),
      });
      toast({ title: 'PDF erstellt', description: 'Der Meldebogen wurde als PDF bereitgestellt.' });
    } catch (e) {
      logError('Handzettel-PDF-Export fehlgeschlagen:', e);
      toast({ title: 'Fehler', description: 'Das PDF konnte nicht erstellt werden.', variant: 'destructive' });
    } finally {
      setIsExporting(false);
    }
  };

  // Druck mit kurzem Nutzerfeedback (der window.print()-Dialog erscheint sonst
  // kommentarlos bzw. in der App gar nicht – dann hilft der PDF-Button).
  const handlePrintClick = async () => {
    toast({ title: 'Druckansicht wird vorbereitet…', description: 'Falls kein Druckdialog erscheint, bitte „PDF" nutzen.' });
    await printDurchgang();
  };

  return (
    <div className={showGesamtTab ? "space-y-6" : "container mx-auto py-8 space-y-6"}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <BackButton className="mr-2" fallbackHref={backButtonHref} />
          <FileText className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-semibold text-primary">
              {showGesamtTab ? "Meldebögen" : "Meldebogen-Generator"}
            </h1>
            <p className="text-muted-foreground">
              Erstellen Sie Durchgangs-Meldebögen für Wettkämpfe
            </p>
          </div>
        </div>
        {!showGesamtTab && (
          <div className="flex flex-wrap gap-2">
            <Link href="/gesamtergebnisliste-generator">
              <Button variant="outline" size="sm">
                <BarChart3 className="mr-2 h-4 w-4" />
                Gesamt
              </Button>
            </Link>
            <Link href="/dokumente#ligalisten">
              <Button variant="outline" size="sm">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Zurück
              </Button>
            </Link>
          </div>
        )}
      </div>

      {showGesamtTab && (
        <div className="flex space-x-1 mb-6 border-b">
          <button
            onClick={() => setActiveTab('durchgang')}
            className={`px-4 py-2 font-medium text-sm rounded-t-lg ${
              activeTab === 'durchgang'
                ? 'bg-primary text-primary-foreground border-b-2 border-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileText className="inline mr-2 h-4 w-4" />
            Durchgangs-Meldebogen
          </button>
          <button
            onClick={() => setActiveTab('gesamt')}
            className={`px-4 py-2 font-medium text-sm rounded-t-lg ${
              activeTab === 'gesamt'
                ? 'bg-primary text-primary-foreground border-b-2 border-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Gesamtergebnisliste
          </button>
        </div>
      )}

      {(!showGesamtTab || activeTab === 'durchgang') && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Meldebogen konfigurieren</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="season-select">Saison</Label>
                    <NativeSelect
                      value={selectedSeasonId}
                      onValueChange={setSelectedSeasonId}
                      placeholder="Saison wählen"
                      options={seasons.map(season => ({ value: season.id, label: season.name }))}
                    />
                  </div>

                  <div>
                    <Label htmlFor="league-select">Liga *</Label>
                    <NativeSelect
                      value={selectedLeagueId}
                      onValueChange={setSelectedLeagueId}
                      placeholder="Liga wählen"
                      options={availableLeagues.map(league => ({ value: league.id, label: league.name }))}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="durchgang-select">Durchgang</Label>
                  <NativeSelect
                    value={selectedDurchgang.toString()}
                    onValueChange={(value) => setSelectedDurchgang(parseInt(value))}
                    placeholder="Durchgang wählen"
                    options={[1,2,3,4,5].map(dg => ({ value: dg.toString(), label: `${dg}. Durchgang` }))}
                  />
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label htmlFor="datum">Datum</Label>
                    <Input
                      id="datum"
                      type="date"
                      value={wettkampfData.datum}
                      onChange={(e) => setWettkampfData(prev => ({
                        ...prev,
                        datum: e.target.value
                      }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="uhrzeit">Uhrzeit</Label>
                    <Input
                      id="uhrzeit"
                      type="time"
                      value={wettkampfData.uhrzeit}
                      onChange={(e) => setWettkampfData(prev => ({
                        ...prev,
                        uhrzeit: e.target.value
                      }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="ort">Ort</Label>
                    <Input
                      id="ort"
                      value={wettkampfData.ort}
                      onChange={(e) => setWettkampfData(prev => ({
                        ...prev,
                        ort: e.target.value
                      }))}
                      placeholder="z.B. Einbeck"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Vorschau</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="print-area border rounded-lg p-4 bg-white text-black text-xs mx-auto overflow-auto flex flex-col" style={{width: '100%', maxWidth: '400px', maxHeight: '600px'}}>
                  <div className="flex justify-between items-start mb-4">
                    <div className="border p-2 text-xs">
                      <div className="font-bold mb-1">Ergebnisse an:</div>
                      <div>RWK-Leitung</div>
                      <div>rwk-leiter-ksve@gmx.de</div>
                    </div>
                    <div className="text-center flex-1">
                      <h1 className="text-lg font-bold">Kreisschützenverband Einbeck</h1>
                      <h2 className="text-md">{selectedSeasonId ? seasons.find(s => s.id === selectedSeasonId)?.name || 'Rundenwettkampf' : 'Rundenwettkampf'}</h2>
                      <div className="mt-2">
                        <span className="mr-2">Meldebogen für </span>
                        <span>{selectedLeagueId ? availableLeagues.find(l => l.id === selectedLeagueId)?.name || 'Liga wählen' : 'Liga wählen'}</span>
                      </div>
                    </div>
                    <div className="flex-shrink-0">
                      <img src="/images/logo.png" alt="Logo" className="w-24 h-24 object-contain" style={{width: '100px', height: '100px'}} />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-4 mb-4 text-xs">
                    <div>Durchgang: <span className="font-bold">{selectedDurchgang}</span></div>
                    <div>Datum: <span className="font-bold">{wettkampfData.datum ? new Date(wettkampfData.datum).toLocaleDateString('de-DE') : '__.__.____'}</span></div>
                    <div>Uhrzeit: <span className="font-bold">{wettkampfData.uhrzeit}</span></div>
                    <div>Ort: <span className="font-bold">{wettkampfData.ort || '___________'}</span></div>
                  </div>

                  <table className="w-full border-collapse border text-xs flex-1">
                    <thead>
                      <tr className="bg-yellow-100">
                        <th className="border p-1 text-left w-1/4">Verein</th>
                        <th className="border p-1 text-left w-1/3">Name</th>
                        <th className="border p-1 text-center w-1/6">Ringe</th>
                        <th className="border p-1 text-center w-1/6">Nachschießen</th>
                        <th className="border p-1 text-center w-1/6">Unterschrift MF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoadingTeams ? (
                        <tr>
                          <td colSpan={5} className="border p-2 text-center">Lade Mannschaften...</td>
                        </tr>
                      ) : teams.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="border p-2 text-center">Keine Mannschaften gefunden</td>
                        </tr>
                      ) : (
                        teams
                          .sort((a, b) => {
                            const aIsEinzel = a.name.toLowerCase().includes('einzel');
                            const bIsEinzel = b.name.toLowerCase().includes('einzel');
                            if (aIsEinzel && !bIsEinzel) return 1;
                            if (!aIsEinzel && bIsEinzel) return -1;
                            return 0;
                          })
                          .map((team) => {
                            const isEinzelTeam = team.name.toLowerCase().includes('einzel');
                            const shooterCount = isEinzelTeam ? (team.shooters?.length || 1) : 3;
                            const rowSpan = shooterCount + 1;
                            
                            return (
                              <React.Fragment key={team.id}>
                                {Array.from({ length: shooterCount }).map((_, shooterIndex) => (
                                  <tr key={`${team.id}-${shooterIndex}`}>
                                    {shooterIndex === 0 && (
                                      <td className="border p-0.5 font-bold text-xs" rowSpan={rowSpan}>
                                        {team.name}
                                      </td>
                                    )}
                                    <td className="border p-0.5 text-xs">
                                      {team.shooters?.[shooterIndex]?.name || `Schütze ${shooterIndex + 1}`}
                                    </td>
                                    <td className="border p-0.5 h-6"></td>
                                    <td className="border p-0.5 h-6"></td>
                                    {shooterIndex === 0 && (
                                      <td className="border p-0.5" rowSpan={rowSpan}></td>
                                    )}
                                  </tr>
                                ))}
                                <tr className="h-4">
                                  <td className="border p-0.5 text-xs italic" colSpan={4}>
                                    {team.captainName ? (
                                      <>
                                        Ansprechpartner: {team.captainName}
                                        {darfKontaktZeigen && team.captainPhone ? `, ${team.captainPhone}` : ''}
                                        {darfKontaktZeigen && team.captainEmail ? `, ${team.captainEmail}` : ''}
                                      </>
                                    ) : ''}
                                  </td>
                                </tr>
                              </React.Fragment>
                            );
                          })
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>

          {datenFehler && (
            <Card className="border-destructive">
              <CardContent className="pt-6 space-y-3">
                <p className="text-sm text-destructive">{datenFehler} Drucken und PDF sind gesperrt, bis alles geladen ist (keine Ausgabe mit leeren Listen).</p>
                <Button type="button" onClick={() => setNeuLadenZaehler(z => z + 1)}>Erneut versuchen</Button>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" onClick={handlePrintClick} disabled={!selectedSeasonId || !selectedLeagueId || !!datenFehler || isLoadingTeams}>
                  <Printer className="mr-2 h-4 w-4" />
                  Drucken
                </Button>
                <Button onClick={exportPdf} disabled={!selectedSeasonId || !selectedLeagueId || isExporting || !!datenFehler || isLoadingTeams}>
                  {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                  Als PDF {typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.() ? 'teilen' : 'speichern'}
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                In der App bitte „Als PDF teilen" nutzen – der Druckdialog ist dort nicht verfügbar.
              </p>
            </CardContent>
          </Card>
        </>
      )}

      {showGesamtTab && activeTab === 'gesamt' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Konfiguration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Saison</Label>
                  <NativeSelect
                    value={selectedSeasonId}
                    onValueChange={setSelectedSeasonId}
                    placeholder="Saison wählen"
                    options={seasons.map(season => ({ value: season.id, label: season.name }))}
                  />
                </div>
                <div>
                  <Label>Liga *</Label>
                  <NativeSelect
                    value={selectedLeagueId}
                    onValueChange={setSelectedLeagueId}
                    placeholder="Liga wählen"
                    options={availableLeagues.map(league => ({ value: league.id, label: league.name }))}
                  />
                </div>
                <div>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={loadResults}
                      onChange={async (e) => {
                        setLoadResults(e.target.checked);
                        if (e.target.checked && selectedSeasonId && selectedLeagueId) {
                          await loadExistingResults();
                        } else {
                          setResults({});
                        }
                      }}
                      className="rounded border-gray-300"
                    />
                    <span className="text-sm font-medium">Vorhandene Ergebnisse aus Datenbank laden</span>
                  </label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Lädt bereits erfasste Durchgangs-Ergebnisse in die Tabelle
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>Gesamtergebnisliste (5 Durchgänge)</CardTitle>
                <Button variant="outline" onClick={async () => {
                  const printContent = document.querySelector('.gesamt-print-area');
                  if (!printContent) return;

                  const gesamtPrintStyles = `
                    @page { size: A4 landscape; margin: 8mm; }
                    @media print { 
                      * { color: black !important; background: white !important; }
                      body { margin: 0; padding: 0; font-family: Arial, sans-serif; font-size: 10px; }
                      .gesamt-print-area { width: 100% !important; height: 100% !important; transform: none !important; }
                      table { width: 100% !important; font-size: 8px !important; }
                      th, td { font-size: 8px !important; padding: 2px !important; }
                      .bg-yellow-100 { background-color: #fef3c7 !important; }
                      .bg-gray-100 { background-color: #f3f4f6 !important; }
                    }
                    body { margin: 0; padding: 0; font-family: Arial, sans-serif; font-size: 10px; }
                    table { border-collapse: collapse; width: 100%; }
                    th, td { border: 1px solid black; padding: 2px; text-align: left; }
                    .bg-yellow-100 { background-color: #fef3c7; }
                    .bg-gray-100 { background-color: #f3f4f6; }
                    .border { border: 1px solid black; }
                    .font-bold { font-weight: bold; }
                    .text-center { text-align: center; }
                    .text-xs { font-size: 8px; }
                    .italic { font-style: italic; }
                    .flex { display: flex; }
                    .justify-between { justify-content: space-between; }
                    .items-center { align-items: center; }
                    .flex-1 { flex: 1; }
                    .mb-4 { margin-bottom: 16px; }
                    img { width: 60px !important; height: 60px !important; object-fit: contain !important; }
                  `;

                  if (isMobile()) {
                    // Mobile: Direct print with better element handling
                    const allElements = document.querySelectorAll<HTMLElement>('*');
                    const gesamtPrintArea = document.querySelector<HTMLElement>('.gesamt-print-area');
                    
                    // Hide all elements except print area
                    allElements.forEach(el => {
                      if (!gesamtPrintArea?.contains(el) && el !== gesamtPrintArea) {
                        el.style.display = 'none';
                      }
                    });
                    
                    // Show and style print area
                    if (gesamtPrintArea) {
                      gesamtPrintArea.style.display = 'block';
                      gesamtPrintArea.style.position = 'fixed';
                      gesamtPrintArea.style.top = '0';
                      gesamtPrintArea.style.left = '0';
                      gesamtPrintArea.style.width = '100vw';
                      gesamtPrintArea.style.height = '100vh';
                      gesamtPrintArea.style.backgroundColor = 'white';
                      gesamtPrintArea.style.zIndex = '9999';
                      gesamtPrintArea.style.transform = 'none';
                      gesamtPrintArea.style.fontSize = '10px';
                    }
                    
                    // Trigger print
                    setTimeout(() => {
                      window.print();
                      
                      // Restore original styles after print
                      setTimeout(() => {
                        allElements.forEach(el => {
                          el.style.display = '';
                        });
                        if (gesamtPrintArea) {
                          gesamtPrintArea.style.position = '';
                          gesamtPrintArea.style.top = '';
                          gesamtPrintArea.style.left = '';
                          gesamtPrintArea.style.width = '';
                          gesamtPrintArea.style.height = '';
                          gesamtPrintArea.style.backgroundColor = '';
                          gesamtPrintArea.style.zIndex = '';
                          gesamtPrintArea.style.transform = '';
                          gesamtPrintArea.style.fontSize = '';
                        }
                      }, 1000);
                    }, 100);
                  } else {
                    // Desktop: Use iframe method
                    const iframe = document.createElement('iframe');
                    iframe.style.position = 'absolute';
                    iframe.style.left = '-9999px';
                    iframe.style.width = '1px';
                    iframe.style.height = '1px';
                    document.body.appendChild(iframe);
                    
                    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
                    iframeDoc?.write(`
                      <html>
                        <head>
                          <title>Gesamtergebnisliste</title>
                          <style>${gesamtPrintStyles}</style>
                        </head>
                        <body>${printContent.innerHTML}</body>
                      </html>
                    `);
                    iframeDoc?.close();
                    
                    setTimeout(() => {
                      iframe.contentWindow?.print();
                      setTimeout(() => {
                        document.body.removeChild(iframe);
                      }, 1000);
                    }, 500);
                  }
                }} disabled={!selectedSeasonId || !selectedLeagueId || !!datenFehler || isLoadingTeams} size="sm">
                  <Printer className="mr-2 h-4 w-4" />
                  Drucken
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="gesamt-print-area border rounded-lg p-2 bg-white overflow-x-auto" style={{
                transform: `scale(${Math.max(0.75, 1 - (teams.length * 0.02))})`, 
                transformOrigin: 'top left', 
                width: '130%'
              }}>
                <div className="flex justify-between items-center mb-4">
                  <img src="/images/logo.png" alt="Logo" className="w-12 h-12 object-contain" />
                  <div className="text-center flex-1">
                    <h1 className="text-lg font-bold">Kreisschützenverband Einbeck</h1>
                    <h2 className="text-md">Gesamtergebnisliste - {availableLeagues.find(l => l.id === selectedLeagueId)?.name || 'Liga'}</h2>
                  </div>
                </div>

                {selectedLeagueId ? (
                  <table className="w-full border-collapse border text-xs">
                    <thead>
                      <tr className="bg-yellow-100">
                        <th className="border p-1 text-left" rowSpan={3}>Mannschaft</th>
                        <th className="border p-1 text-left" rowSpan={3}>Name</th>
                        <th className="border p-1 text-center" colSpan={2}>1. Durchgang</th>
                        <th className="border p-1 text-center" colSpan={2}>2. Durchgang</th>
                        <th className="border p-1 text-center" colSpan={2}>3. Durchgang</th>
                        <th className="border p-1 text-center" colSpan={2}>4. Durchgang</th>
                        <th className="border p-1 text-center" colSpan={2}>5. Durchgang</th>
                        <th className="border p-1 text-center" colSpan={2}>Platz</th>
                      </tr>
                      <tr className="bg-yellow-100">
                        <td className="border p-2 text-center text-xs" colSpan={2}></td>
                        <td className="border p-2 text-center text-xs" colSpan={2}></td>
                        <td className="border p-2 text-center text-xs" colSpan={2}></td>
                        <td className="border p-2 text-center text-xs" colSpan={2}></td>
                        <td className="border p-2 text-center text-xs" colSpan={2}></td>
                        <th className="border p-1 text-center text-xs" rowSpan={2}>Einzel</th>
                        <th className="border p-1 text-center text-xs" rowSpan={2}>Mannschaft</th>
                      </tr>
                      <tr className="bg-yellow-100">
                        <th className="border p-0.5 text-center text-xs">Ringe</th>
                        <th className="border p-0.5 text-center text-xs">Gesamt</th>
                        <th className="border p-0.5 text-center text-xs">Ringe</th>
                        <th className="border p-0.5 text-center text-xs">Gesamt</th>
                        <th className="border p-0.5 text-center text-xs">Ringe</th>
                        <th className="border p-0.5 text-center text-xs">Gesamt</th>
                        <th className="border p-0.5 text-center text-xs">Ringe</th>
                        <th className="border p-0.5 text-center text-xs">Gesamt</th>
                        <th className="border p-0.5 text-center text-xs">Ringe</th>
                        <th className="border p-0.5 text-center text-xs">Gesamt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoadingTeams ? (
                        <tr>
                          <td colSpan={13} className="border p-2 text-center">Lade Mannschaften...</td>
                        </tr>
                      ) : teams.length === 0 ? (
                        <tr>
                          <td colSpan={13} className="border p-2 text-center">Keine Mannschaften gefunden</td>
                        </tr>
                      ) : (
                        teams
                          .sort((a, b) => {
                            const aIsEinzel = a.name.toLowerCase().includes('einzel');
                            const bIsEinzel = b.name.toLowerCase().includes('einzel');
                            if (aIsEinzel && !bIsEinzel) return 1;
                            if (!aIsEinzel && bIsEinzel) return -1;
                            return a.name.localeCompare(b.name);
                          })
                          .map((team) => {
                          const isEinzelTeam = team.name.toLowerCase().includes('einzel');
                          const shooterCount = isEinzelTeam ? (team.shooters?.length || 1) : 3;
                          const rowSpan = shooterCount + 2;
                          
                          return (
                            <React.Fragment key={team.id}>
                              {Array.from({ length: shooterCount }).map((_, shooterIndex) => (
                                <tr key={`${team.id}-${shooterIndex}`}>
                                  {shooterIndex === 0 && (
                                    <td className="border p-1 font-bold text-xs bg-gray-100" rowSpan={rowSpan}>
                                      {team.name}
                                    </td>
                                  )}
                                  <td className="border p-1 text-xs">
                                    {team.shooters?.[shooterIndex]?.name || `Schütze ${shooterIndex + 1}`}
                                  </td>
                                  {[1, 2, 3, 4, 5].map(round => {
                                    const shooterId = team.shooters?.[shooterIndex]?.id;
                                    const resultKey = `${team.id}-${shooterId}-${round}`;
                                    const rings = results[resultKey] ?? ''; // 0 Ringe ist ein gültiges Ergebnis
                                    
                                    // Berechne Gesamt nur wenn Ringe vorhanden
                                    let gesamt: number | string = '';
                                    if (rings !== '') {
                                      let sum = 0;
                                      for (let r = 1; r <= round; r++) {
                                        const key = `${team.id}-${shooterId}-${r}`;
                                        const value = parseInt(results[key]) || 0;
                                        if (value > 0) sum += value;
                                      }
                                      gesamt = sum;
                                    }
                                    
                                    return (
                                      <React.Fragment key={round}>
                                        <td className="border p-1 text-xs text-center">{rings}</td>
                                        <td className="border p-1 text-xs text-center">{gesamt}</td>
                                      </React.Fragment>
                                    );
                                  })}
                                  {/* Platz Spalten */}
                                  <td className="border p-1"></td>
                                  <td className="border p-1"></td>
                                </tr>
                              ))}
                              <tr>
                                <td className="border p-1 font-bold text-xs bg-yellow-100">Total</td>
                                {[1, 2, 3, 4, 5].map(round => {
                                  const teamRoundTotal = team.shooters?.reduce((sum, shooter) => {
                                    const resultKey = `${team.id}-${shooter.id}-${round}`;
                                    const rings = parseInt(results[resultKey]) || 0;
                                    return sum + rings;
                                  }, 0) || 0;
                                  
                                  // Berechne Team-Gesamt nur wenn Team-Ringe vorhanden
                                  let teamGesamt: number | string = '';
                                  const hatTeamErgebnis = team.shooters?.some(shooter => {
                                    const wert = results[`${team.id}-${shooter.id}-${round}`];
                                    return wert !== undefined && wert !== '';
                                  });
                                  if (hatTeamErgebnis || teamRoundTotal > 0) {
                                    let sum = 0;
                                    for (let r = 1; r <= round; r++) {
                                      const roundSum = team.shooters?.reduce((teamSum, shooter) => {
                                        const key = `${team.id}-${shooter.id}-${r}`;
                                        const value = parseInt(results[key]) || 0;
                                        return teamSum + value;
                                      }, 0) || 0;
                                      sum += roundSum;
                                    }
                                    teamGesamt = sum;
                                  }
                                  
                                  return (
                                    <React.Fragment key={round}>
                                      <td className="border p-1 font-bold text-xs bg-yellow-100 text-center">
                                        {teamRoundTotal > 0 ? teamRoundTotal : ''}
                                      </td>
                                      <td className="border p-1 font-bold text-xs bg-yellow-100 text-center">
                                        {teamGesamt}
                                      </td>
                                    </React.Fragment>
                                  );
                                })}
                                <td className="border p-1 font-bold text-xs bg-yellow-100"></td>
                                <td className="border p-1 font-bold text-xs bg-yellow-100"></td>
                              </tr>
                              <tr>
                                <td className="border p-1 text-xs italic" colSpan={13}>
                                  {team.captainName ? (
                                    <>
                                      Ansprechpartner: {team.captainName}
                                      {darfKontaktZeigen && team.captainPhone ? `, ${team.captainPhone}` : ''}
                                      {darfKontaktZeigen && team.captainEmail ? `, ${team.captainEmail}` : ''}
                                    </>
                                  ) : ''}
                                </td>
                              </tr>
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                ) : (
                  <div className="text-center p-8 text-muted-foreground">
                    <p>Bitte wählen Sie eine Liga aus, um die Gesamtergebnisliste anzuzeigen.</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
