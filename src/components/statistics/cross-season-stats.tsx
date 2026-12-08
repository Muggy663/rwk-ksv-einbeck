"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { logError, logWarn } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, Search, TrendingUp, Medal, LineChart as LineChartIcon, ChevronDown, ChevronRight } from 'lucide-react';
import { db } from '@/lib/firebase/config';
import { collection, query, where, orderBy, startAt, endAt, limit } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler, istNichtGefunden, meldeVerbindungsproblem } from '@/lib/utils/verbindung';
import { praefixVarianten, passtZuBegriffen, eindeutigNachSchluessel, mitBegrenzterParallelitaet } from '@/lib/utils/schuetzen-suche';
import { useToast } from '@/hooks/use-toast';
import {
  ResponsiveContainer,
  LineChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Line,
  ReferenceLine,
} from 'recharts';

interface ShooterScore {
  shooterId: string;
  shooterName: string;
  competitionYear: number;
  leagueType: string;
  leagueName: string;
  durchgang: number;
  totalRinge: number;
}

// Einzelergebnis eines Durchgangs (für die aufklappbare Detailansicht/Kontrolle).
interface RoundResult {
  durchgang: number;
  totalRinge: number;
  leagueName: string;
  leagueType: string;
}

interface ShooterStats {
  shooterId: string;
  shooterName: string;
  years: number[];
  averageByYear: { [year: number]: number };
  totalByYear: { [year: number]: number };
  roundsByYear: { [year: number]: number };
  bestScore: number;
  worstScore: number;
  overallAverage: number;
  // Einzelne Durchgänge je Saison (sortiert nach Durchgang) – zum Nachvollziehen der Berechnung.
  detailsByYear: { [year: number]: RoundResult[] };
}

export function CrossSeasonStats() {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedShooter, setSelectedShooter] = useState<string | null>(null);
  const [selectedDiscipline, setSelectedDiscipline] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [shooterStats, setShooterStats] = useState<ShooterStats | null>(null);
  const [searchResults, setSearchResults] = useState<{ id: string; name: string; clubName?: string }[]>([]);
  const [clubMap, setClubMap] = useState<Record<string, string>>({});
  // Welche Saison-Zeile in den Details ist aufgeklappt (zeigt die Einzeldurchgänge).
  const [expandedYear, setExpandedYear] = useState<number | null>(null);
  // Name des zuletzt ausgewählten Schützen – überlebt das Leeren von searchResults.
  const selectedShooterNameRef = useRef<string>('');

  // Fehlerzustände und Zähler, um veraltete Antworten zu verwerfen
  const [suchFehler, setSuchFehler] = useState<string | null>(null);
  const [statsFehler, setStatsFehler] = useState<string | null>(null);
  // Jahre/Disziplinen, deren Daten nicht geladen werden konnten (Ergebnis ist dann unvollständig)
  const [unvollstaendig, setUnvollstaendig] = useState<string[]>([]);
  const suchZaehler = useRef(0);
  const statsZaehler = useRef(0);

  // Vereine einmalig laden (id → Name), um sie in der Trefferliste anzuzeigen.
  useEffect(() => {
    let aktuell = true;
    getDocsRobust(collection(db, 'clubs'))
      .then(snap => {
        if (!aktuell) return;
        const map: Record<string, string> = {};
        snap.forEach(d => {
          const data = d.data() as any;
          map[d.id] = data.shortName || data.name || d.id;
        });
        setClubMap(map);
      })
      .catch(() => {
        // Vereinsnamen sind nur Zusatzinfo – die Suche bleibt auch ohne Verein nutzbar.
      });
    return () => { aktuell = false; };
  }, []);

  const handleSearch = async (term?: string) => {
    const suchbegriff = (term ?? searchTerm).trim();
    if (suchbegriff.length < 3) {
      toast({
        title: "Zu kurzer Suchbegriff",
        description: "Bitte geben Sie mindestens 3 Zeichen ein.",
        variant: "destructive"
      });
      return;
    }

    // Neue Suche: vorherige Auswahl und Ergebnisse zurücksetzen, damit der
    // Ablauf konsistent bleibt (erst Schütze auswählen, dann Disziplin) und
    // keine veraltete Statistik stehen bleibt.
    setSelectedShooter(null);
    setShooterStats(null);
    setSelectedDiscipline('all');
    setSuchFehler(null);
    setStatsFehler(null);
    setUnvollstaendig([]);

    const id = ++suchZaehler.current;
    setIsLoading(true);
    try {
      // Gezielte Präfix-Suche statt die ganze shooters-Sammlung zu laden:
      // 'name' (ganze Eingabe) sowie 'lastName' (erstes/letztes Wort), je höchstens 20 Treffer.
      const shootersRef = collection(db, 'shooters');
      const woerter = suchbegriff.split(/\s+/).filter(Boolean);
      const abfragen: { feld: string; wert: string }[] = [
        ...praefixVarianten(suchbegriff).map(wert => ({ feld: 'name', wert })),
        ...Array.from(new Set([woerter[0], woerter[woerter.length - 1]]))
          .flatMap(w => praefixVarianten(w))
          .map(wert => ({ feld: 'lastName', wert })),
      ];
      const snapshots = await Promise.all(
        abfragen.map(({ feld, wert }) =>
          getDocsRobust(
            query(shootersRef, orderBy(feld), startAt(wert), endAt(wert + '\uf8ff'), limit(20))
          )
        )
      );
      if (id !== suchZaehler.current) return;

      const gefunden = new Map<string, { id: string; name: string; clubName?: string }>();
      snapshots.forEach(snap => snap.docs.forEach(d => {
        if (gefunden.has(d.id)) return;
        const data = d.data() as any;
        const clubId = data.clubId || data.kmClubId || data.rwkClubId;
        const vollname = (data.name || `${data.firstName || ''} ${data.lastName || ''}`).trim();
        // Jeder eingegebene Begriff muss im Namen vorkommen (Vorname, Nachname, Reihenfolge egal)
        if (!passtZuBegriffen(`${vollname} ${data.firstName || ''} ${data.lastName || ''}`, suchbegriff)) return;
        gefunden.set(d.id, {
          id: d.id,
          name: vollname,
          clubName: clubId ? (clubMap[clubId] || undefined) : undefined,
        });
      }));
      const results = Array.from(gefunden.values()).slice(0, 20);

      setSearchResults(results);

      if (results.length === 0) {
        toast({
          title: "Keine Ergebnisse",
          description: "Es wurden keine Schützen mit diesem Namen gefunden.",
          variant: "destructive"
        });
      }
    } catch (error) {
      if (id !== suchZaehler.current) return;
      logError("Fehler bei der Schützensuche:", error);
      setSearchResults([]);
      setSuchFehler(behandleLadefehler(error));
    } finally {
      if (id === suchZaehler.current) setIsLoading(false);
    }
  };

  const fetchShooterStats = async (shooterId: string, discipline: string) => {
    const id = ++statsZaehler.current;
    setIsLoading(true);
    setStatsFehler(null);
    setUnvollstaendig([]);
    try {
      // Zusammengeführt wird nach Schützen-ID (nicht nach Name): Nur Ergebnisse dieser ID zählen.
      // Zu durchsuchende Jahre: die tatsächlich angelegten Saison-Jahre aus 'seasons'
      // (competitionYear wird manuell vergeben, z.B. Luftdruck "2025/26" als 2026).
      // Ohne Saisonliste gibt es keine verlässliche Grundlage: Fehler statt Raten.
      const seasonsSnap = await getDocsRobust(collection(db, 'seasons'));
      const yearSet = new Set<number>();
      seasonsSnap.forEach(d => {
        const cy = (d.data() as any).competitionYear;
        if (typeof cy === 'number' && !Number.isNaN(cy)) yearSet.add(cy);
      });
      const years = Array.from(yearSet).sort((a, b) => a - b);
      if (id !== statsZaehler.current) return;
      if (years.length === 0) {
        setShooterStats(null);
        toast({
          title: "Keine Saisons",
          description: "Es sind keine Saisons angelegt, daher gibt es keine Ergebnisse.",
          variant: "destructive"
        });
        return;
      }

      // Normalisierte Disziplin-Codes (entsprechen den Collection-Suffixen rwk_scores_JAHR_XX).
      // Der Name wird direkt aus dem Suffix gebildet (getSeasonSpecificScoresCollection kennt 'LD' nicht).
      const disciplines = discipline === 'all' ? ['KK', 'KKP', 'LD'] : [discipline];

      type Quelle = ShooterScore & { id: string; _quelle: string };
      const aufgaben: Array<{ label: string; lauf: () => Promise<Quelle[]> }> = [];
      for (const year of years) {
        for (const disc of disciplines) {
          const collectionName = `rwk_scores_${year}_${disc}`;
          aufgaben.push({
            label: `${year} ${disc}`,
            lauf: async () => {
              try {
                // Bewusst OHNE orderBy (sonst zusammengesetzter Index nötig); sortiert wird clientseitig.
                const snap = await getDocsRobust(
                  query(collection(db, collectionName), where('shooterId', '==', shooterId))
                );
                return snap.docs.map(d => ({ ...d.data(), id: d.id, _quelle: collectionName })) as unknown as Quelle[];
              } catch (error) {
                // Nur 'not-found' heißt: Collection gibt es nicht. Alles andere (Netz, Zeitlimit) ist ein echter Fehler.
                if (istNichtGefunden(error)) return [];
                throw error;
              }
            }
          });
        }
      }

      // Begrenzte Parallelität (4 gleichzeitig), damit ein schwaches Netz nicht überlastet wird
      const laeufe = await mitBegrenzterParallelitaet(aufgaben.map(a => a.lauf), 4);
      if (id !== statsZaehler.current) return;

      const fehlgeschlagen: string[] = [];
      let allScores: Quelle[] = [];
      laeufe.forEach((lauf, i) => {
        if (lauf.status === 'fulfilled') allScores = allScores.concat(lauf.value);
        else fehlgeschlagen.push(aufgaben[i].label);
      });
      setUnvollstaendig(fehlgeschlagen);
      if (fehlgeschlagen.length > 0) {
        logWarn('Schützenstatistik unvollständig:', fehlgeschlagen.join(', '));
        meldeVerbindungsproblem();
      }

      // Nur wirklich identische Dokumente (gleiche Collection und Dokument-ID) zählen einmal.
      // Gültig sind Ergebnisse mit endlichem Ringwert (0 Ringe zählt) und gültigem Durchgang.
      const scores = eindeutigNachSchluessel(allScores, s => `${s._quelle}/${s.id}`).filter(
        s => typeof s.totalRinge === 'number' && Number.isFinite(s.totalRinge) && Number.isFinite(Number(s.durchgang))
      );

      if (scores.length === 0) {
        // Bei fehlgeschlagenen Teilabfragen nicht "keine Ergebnisse" melden: Hinweis "Daten unvollständig" erscheint
        if (fehlgeschlagen.length === 0) {
          toast({
            title: "Keine Ergebnisse",
            description: "Für diesen Schützen wurden keine Ergebnisse gefunden.",
            variant: "destructive"
          });
        }
        setShooterStats(null);
        return;
      }

      // Statistiken berechnen
      const statYears = Array.from(new Set(scores.map(score => score.competitionYear))).sort();
      const averageByYear: { [year: number]: number } = {};
      const totalByYear: { [year: number]: number } = {};
      const roundsByYear: { [year: number]: number } = {};
      const detailsByYear: { [year: number]: RoundResult[] } = {};

      let allRingScores: number[] = [];

      statYears.forEach(year => {
        // Einzelne Durchgänge dieser Saison, nach Durchgang sortiert.
        const yearDetails: RoundResult[] = scores
          .filter(score => score.competitionYear === year)
          .map(score => ({
            durchgang: score.durchgang,
            totalRinge: score.totalRinge,
            leagueName: score.leagueName,
            leagueType: score.leagueType,
          }))
          .sort((a, b) => a.durchgang - b.durchgang);

        const yearScores = yearDetails.map(d => d.totalRinge);

        detailsByYear[year] = yearDetails;
        totalByYear[year] = yearScores.reduce((sum, score) => sum + score, 0);
        roundsByYear[year] = yearScores.length;
        averageByYear[year] = totalByYear[year] / roundsByYear[year];

        allRingScores = [...allRingScores, ...yearScores];
      });

      const bestScore = Math.max(...allRingScores);
      const worstScore = Math.min(...allRingScores);
      const overallAverage = allRingScores.reduce((sum, score) => sum + score, 0) / allRingScores.length;

      setShooterStats({
        shooterId,
        shooterName: scores[0].shooterName,
        years: statYears,
        averageByYear,
        totalByYear,
        roundsByYear,
        bestScore,
        worstScore,
        overallAverage,
        detailsByYear
      });

    } catch (error) {
      if (id !== statsZaehler.current) return;
      logError("Fehler beim Laden der Schützenstatistik:", error);
      setShooterStats(null);
      setStatsFehler(behandleLadefehler(error));
    } finally {
      if (id === statsZaehler.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    if (selectedShooter) {
      fetchShooterStats(selectedShooter, selectedDiscipline);
    }
  }, [selectedShooter, selectedDiscipline]);

  // Optionale Vorauswahl per URL-Parameter (?shooter=Name), z.B. aus den RWK-Tabellen
  // verlinkt: Suchfeld vorbefuellen und automatisch suchen.
  const searchParams = useSearchParams();
  const deeplinkPending = useRef(false);
  useEffect(() => {
    const name = searchParams.get('shooter');
    if (name && name.trim().length >= 3) {
      setSearchTerm(name);
      deeplinkPending.current = true;
      handleSearch(name);
    }
    // Nur beim Mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wenn der Deeplink genau einen Treffer liefert, direkt auswaehlen.
  useEffect(() => {
    if (deeplinkPending.current && searchResults.length === 1) {
      deeplinkPending.current = false;
      handleShooterSelect(searchResults[0].id);
    } else if (deeplinkPending.current && searchResults.length > 1) {
      // Mehrere Treffer: Auswahl dem Nutzer ueberlassen, Deeplink-Automatik beenden.
      deeplinkPending.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchResults]);

  const handleShooterSelect = (shooterId: string) => {
    // Namen des Ausgewählten festhalten, BEVOR searchResults geleert wird –
    // fetchShooterStats braucht ihn, um Namensdubletten mitzuerfassen.
    selectedShooterNameRef.current =
      searchResults.find(r => r.id === shooterId)?.name || '';
    setSelectedShooter(shooterId);
    // Leere die Suchergebnisse, um die Auswahl zu verstecken
    setSearchResults([]);
  };

  const handleDisciplineChange = (value: string) => {
    setSelectedDiscipline(value);
  };

  const renderAverageChart = () => {
    if (!shooterStats) return null;
    
    const data = shooterStats.years.map(year => ({
      year,
      average: shooterStats.averageByYear[year]
    }));
    
    return (
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="year" tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} />
            <YAxis tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} domain={['auto', 'auto']} />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--background))', 
                borderColor: 'hsl(var(--border))',
                borderRadius: 'var(--radius)'
              }} 
              labelStyle={{ color: 'hsl(var(--foreground))' }}
            />
            <Legend />
            <Line 
              type="monotone" 
              dataKey="average" 
              stroke="hsl(var(--primary))" 
              strokeWidth={2}
              name="Durchschnitt" 
              dot={{ r: 5, fill: 'hsl(var(--primary))' }}
              activeDot={{ r: 8 }}
            />
            <ReferenceLine 
              y={shooterStats.overallAverage} 
              label={{ 
                value: `Ø ${shooterStats.overallAverage.toFixed(2)}`, 
                position: 'right', 
                fill: 'hsl(var(--muted-foreground))'
              }} 
              stroke="hsl(var(--accent))" 
              strokeDasharray="3 3" 
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  };

  const renderProgressionChart = () => {
    if (!shooterStats) return null;
    
    // Erstelle einen flachen Array mit allen Ergebnissen und ihren Metadaten.
    // Es werden die ECHTEN Durchgangsnummern verwendet (nicht der Array-Index),
    // damit der Verlauf mit den Saisondetails übereinstimmt.
    const allScores: { year: number; round: number; score: number }[] = [];
    
    shooterStats.years.forEach(year => {
      const yearDetails = shooterStats.detailsByYear[year] || [];
      yearDetails.forEach(d => {
        allScores.push({
          year,
          round: d.durchgang,
          score: d.totalRinge
        });
      });
    });
    
    // Sortiere nach Jahr und Durchgang
    allScores.sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.round - b.round;
    });
    
    // Füge einen fortlaufenden Index hinzu
    const data = allScores.map((item, index) => ({
      ...item,
      index: index + 1,
      label: `${item.year} DG${item.round}`
    }));
    
    return (
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis 
              dataKey="index" 
              tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }}
              label={{ value: 'Durchgänge chronologisch', position: 'insideBottom', offset: -5 }}
            />
            <YAxis tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} domain={['auto', 'auto']} />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--background))', 
                borderColor: 'hsl(var(--border))',
                borderRadius: 'var(--radius)'
              }} 
              labelStyle={{ color: 'hsl(var(--foreground))' }}
              formatter={(value, _name, props) => {
                const item = data[props.payload.index];
                return [`${value} Ringe`, `${item.year} DG${item.round}`];
              }}
            />
            <Legend />
            <Line 
              type="monotone" 
              dataKey="score" 
              stroke="hsl(var(--primary))" 
              strokeWidth={2}
              name="Ergebnis" 
              dot={{ r: 4, fill: 'hsl(var(--primary))' }}
              activeDot={{ r: 6 }}
            />
            <ReferenceLine 
              y={shooterStats.overallAverage} 
              label={{ 
                value: `Ø ${shooterStats.overallAverage.toFixed(2)}`, 
                position: 'right', 
                fill: 'hsl(var(--muted-foreground))'
              }} 
              stroke="hsl(var(--accent))" 
              strokeDasharray="3 3" 
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  };

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center">
          <TrendingUp className="mr-2 h-5 w-5" />
          Saisonübergreifende Statistiken
        </CardTitle>
        <CardDescription>
          Analysieren Sie die Leistungsentwicklung eines Schützen über mehrere Saisons hinweg.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-4">
          {/* Schritt 1: Schütze suchen – nimmt die volle Breite ein. */}
          <div className="space-y-2">
            <Label htmlFor="shooterSearch">Schütze suchen</Label>
            <div className="flex gap-2">
              <Input
                id="shooterSearch"
                placeholder="Name des Schützen eingeben"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="flex-grow"
              />
              <Button onClick={() => handleSearch()} disabled={isLoading || searchTerm.trim().length < 3}>
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Search className="h-4 w-4 mr-2" />}
                Suchen
              </Button>
            </div>
          </div>

          {/* Schritt 2: Disziplin – erst NACH Auswahl eines Schützen sichtbar. */}
          {selectedShooter && (
            <div className="w-full md:w-1/2 space-y-2">
              <Label htmlFor="disciplineSelect">Disziplin</Label>
              <Select
                value={selectedDiscipline}
                onValueChange={handleDisciplineChange}
              >
                <SelectTrigger id="disciplineSelect">
                  <SelectValue placeholder="Disziplin auswählen" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle Disziplinen</SelectItem>
                  <SelectItem value="KK">Kleinkaliber Gewehr (KK)</SelectItem>
                  <SelectItem value="KKP">Kleinkaliber Pistole (KKP)</SelectItem>
                  <SelectItem value="LD">Luftdruck (LG/LP)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="border rounded-md p-2 max-h-40 overflow-y-auto">
              <p className="text-sm text-muted-foreground mb-2">Suchergebnisse:</p>
              <ul className="space-y-1">
                {searchResults.map(result => (
                  <li key={result.id}>
                    <Button
                      variant="ghost"
                      className="w-full justify-start text-left h-auto py-2"
                      onClick={() => handleShooterSelect(result.id)}
                    >
                      <span className="font-medium text-foreground">{result.name}</span>
                      {result.clubName && (
                        <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                          {result.clubName}
                        </span>
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        
        {suchFehler && !isLoading && (
          <FehlerKarte titel="Suche fehlgeschlagen" meldung={suchFehler} onRetry={() => handleSearch()} />
        )}

        {(statsFehler || unvollstaendig.length > 0) && !isLoading && (
          <FehlerKarte
            titel="Daten unvollständig"
            meldung={statsFehler ?? `Nicht geladen: ${unvollstaendig.join(', ')}. Angezeigte Werte können unvollständig sein.`}
            onRetry={() => selectedShooter && fetchShooterStats(selectedShooter, selectedDiscipline)}
          />
        )}

        {isLoading && (
          <div className="flex justify-center items-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary mr-3" />
            <p>Daten werden geladen...</p>
          </div>
        )}
        
        {!isLoading && shooterStats && (
          <div className="space-y-6">
            <div className="bg-muted/20 p-4 rounded-lg">
              <h3 className="text-xl font-semibold mb-2">{shooterStats.shooterName}</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Erfasste Saisons</p>
                  <p className="font-medium">{shooterStats.years.join(', ')}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Gesamtdurchschnitt</p>
                  <p className="font-medium">{shooterStats.overallAverage.toFixed(2)} Ringe</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Bestes/Schlechtestes Ergebnis</p>
                  <p className="font-medium">{shooterStats.bestScore} / {shooterStats.worstScore} Ringe</p>
                </div>
              </div>
            </div>
            
            <Tabs defaultValue="average" className="w-full">
              <TabsList>
                <TabsTrigger value="average" className="flex items-center">
                  <LineChartIcon className="h-4 w-4 mr-2" />
                  Durchschnittsentwicklung
                </TabsTrigger>
                <TabsTrigger value="progression" className="flex items-center">
                  <TrendingUp className="h-4 w-4 mr-2" />
                  Leistungsverlauf
                </TabsTrigger>
                <TabsTrigger value="details" className="flex items-center">
                  <Medal className="h-4 w-4 mr-2" />
                  Saisondetails
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="average" className="pt-4">
                <h3 className="text-lg font-semibold mb-4">Durchschnittsentwicklung über die Saisons</h3>
                {renderAverageChart()}
              </TabsContent>
              
              <TabsContent value="progression" className="pt-4">
                <h3 className="text-lg font-semibold mb-4">Chronologischer Leistungsverlauf</h3>
                {renderProgressionChart()}
              </TabsContent>
              
              <TabsContent value="details" className="pt-4">
                <h3 className="text-lg font-semibold mb-4">Detaillierte Saisonübersicht</h3>
                <p className="text-sm text-muted-foreground mb-3">
                  Auf eine Saison klicken, um die einzelnen Durchgänge und die Berechnung anzuzeigen.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2 px-4 w-8"></th>
                        <th className="text-left py-2 px-4">Saison</th>
                        <th className="text-center py-2 px-4">Durchgänge</th>
                        <th className="text-center py-2 px-4">Gesamtergebnis</th>
                        <th className="text-center py-2 px-4">Durchschnitt</th>
                        <th className="text-center py-2 px-4">Entwicklung</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shooterStats.years.map((year, index) => {
                        const prevYear = index > 0 ? shooterStats.years[index - 1] : null;
                        const prevAvg = prevYear ? shooterStats.averageByYear[prevYear] : null;
                        const currentAvg = shooterStats.averageByYear[year];
                        const diff = prevAvg !== null ? currentAvg - prevAvg : null;
                        const isExpanded = expandedYear === year;
                        const details = shooterStats.detailsByYear[year] || [];

                        return (
                          <React.Fragment key={year}>
                            <tr
                              className="border-b hover:bg-muted/20 cursor-pointer"
                              onClick={() => setExpandedYear(isExpanded ? null : year)}
                            >
                              <td className="py-2 px-4 text-muted-foreground">
                                {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                              </td>
                              <td className="py-2 px-4 font-medium">{year}</td>
                              <td className="py-2 px-4 text-center">{shooterStats.roundsByYear[year]}</td>
                              <td className="py-2 px-4 text-center">{shooterStats.totalByYear[year]}</td>
                              <td className="py-2 px-4 text-center font-medium">{currentAvg.toFixed(2)}</td>
                              <td className="py-2 px-4 text-center">
                                {diff !== null ? (
                                  <span className={diff > 0 ? 'text-green-600' : diff < 0 ? 'text-red-600' : 'text-muted-foreground'}>
                                    {diff > 0 ? '+' : ''}{diff.toFixed(2)}
                                  </span>
                                ) : '-'}
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="bg-muted/10">
                                <td></td>
                                <td colSpan={5} className="py-3 px-4">
                                  <div className="space-y-2">
                                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                                      {details.map((d, i) => (
                                        <div key={i} className="rounded-md border bg-background px-2 py-1.5 text-sm">
                                          <div className="text-xs text-muted-foreground">DG {d.durchgang}</div>
                                          <div className="font-semibold">{d.totalRinge} Ringe</div>
                                          {d.leagueName && (
                                            <div className="text-[10px] text-muted-foreground truncate" title={d.leagueName}>
                                              {d.leagueName}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      Kontrolle: {details.map(d => d.totalRinge).join(' + ')} = <strong>{shooterStats.totalByYear[year]}</strong> Ringe
                                      {' '}bei {shooterStats.roundsByYear[year]} Durchgängen →
                                      Ø <strong>{currentAvg.toFixed(2)}</strong>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
