"use client";

import { speichereExcel } from '@/lib/utils/share-or-download';
import { useState, useEffect } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trophy, AlertTriangle, CheckCircle, Filter, Download } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { erfolg, fehler as fehlerMeldung, grundAus } from '@/lib/ui/rueckmeldung';
import { useKMAuth } from '@/hooks/useKMAuth';
import { getShooterClubId } from '@/lib/utils/altersklassen';
import { authFetch } from '@/lib/auth/authFetch';
import { FehlerKarte } from '@/components/ui/fehler-karte';

interface VMMeldung {
  id: string;
  schuetzeName: string;
  verein: string;
  disziplin: string;
  vmErgebnis?: {
    ringe: number;
    datum: string;
    bemerkung: string;
  };
  lmTeilnahme: boolean;
  nurVereinsmeisterschaft: boolean;
  qualifikationStatus?: 'ok' | 'fraglich' | 'fehlt';
}

export default function VMUebersichtPage() {
  const { toast } = useToast();
  const { hasKMAccess, loading: authLoading } = useKMAuth();
  const [meldungen, setMeldungen] = useState<VMMeldung[]>([]);
  const [filteredMeldungen, setFilteredMeldungen] = useState<VMMeldung[]>([]);
  const [loading, setLoading] = useState(true);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [selectedSaison, setSelectedSaison] = useState('');
  const [saisons, setSaisons] = useState<any[]>([]);
  const [selectedDisziplin, setSelectedDisziplin] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [disziplinen, setDisziplinen] = useState<string[]>([]);

  // Qualifikationslimits 2025 (für LM 2026)
  const qualifikationsLimits = {
    '10m Luftgewehr Herren I': 375.1,
    '10m Luftgewehr Damen I': 374.7,
    '10m Luftgewehr Herren II': 372.5,
    '10m Luftgewehr Damen II': 370.7,
    '10m Luftgewehr Herren III': 371.4,
    '10m Luftgewehr Damen III': 365.3,
    '10m Luftgewehr Auflage Senioren I': 309.3,
    '10m Luftgewehr Auflage Seniorinnen I': 308.9,
    'KK - 3x20 Herren I': 502,
    'KK - 3x20 Damen I': 498,
    'KK - 3x20 Herren II': 477,
    'KK - 3x20 Damen II': 475,
    '50m KK Auflage Senioren I': 298.2,
    '50m KK Auflage Seniorinnen I': 297.5,
    '10m Luftpistole Herren I': 352,
    '10m Luftpistole Damen I': 347,
    '10m Luftpistole Herren II': 348,
    '10m Luftpistole Damen II': 344,
    '10m Luftpistole Auflage Senioren I': 289.5,
    '10m Luftpistole Auflage Seniorinnen I': 288.1
  };

  useEffect(() => {
    if (hasKMAccess && !authLoading) {
      loadSaisons();
    }
  }, [hasKMAccess, authLoading]);

  useEffect(() => {
    if (selectedSaison && selectedSaison !== '') {
      loadVMMeldungen();
    }
  }, [selectedSaison]);

  useEffect(() => {
    filterMeldungen();
  }, [meldungen, selectedDisziplin, selectedStatus]);

  const loadSaisons = async () => {
    try {
      const response = await fetch('/api/km/saisons');
      if (response.ok) {
        const data = await response.json();
        const saisonsList = data.data || [];
        
        const sortedSaisons = saisonsList.sort((a: any, b: any) => {
          if (a.name?.includes('Luftdruck') && !b.name?.includes('Luftdruck')) return -1;
          if (!a.name?.includes('Luftdruck') && b.name?.includes('Luftdruck')) return 1;
          const yearA = a.jahr || 0;
          const yearB = b.jahr || 0;
          if (yearA !== yearB) return yearB - yearA;
          return (a.name || '').localeCompare(b.name || '');
        });
        
        setSaisons(sortedSaisons);
      }
    } catch (error) {
      logError('Fehler beim Laden der Saisons:', error);
      toast(fehlerMeldung('Saisons nicht geladen', grundAus(error), 'Bitte lade die Seite neu.'));
    }
  };

  const loadVMMeldungen = async () => {
    setLadeFehler(null);
    try {
      setLoading(true);
      // Lade Meldungen, Schützen und Disziplinen direkt aus Firebase
      const { collection, query, orderBy } = await import('firebase/firestore');
      const { getDocsRobust } = await import('@/lib/firebase/get-docs-robust');
      const { db } = await import('@/lib/firebase/config');
      
      const [meldungenRes, shootersSnapshot, disziplinenRes, clubsRes] = await Promise.all([
        authFetch(`/api/km/meldungen?saison=${selectedSaison}`),
        getDocsRobust(query(collection(db, 'shooters'), orderBy('lastName', 'asc'))),
        fetch('/api/km/disziplinen'),
        fetch('/api/clubs')
      ]);
      
      const schuetzenData = { data: shootersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) };
      
      if (!meldungenRes.ok || !disziplinenRes.ok || !clubsRes.ok) {
        throw new Error('Antwort der API unvollständig');
      }
      {
        const [meldungenData, disziplinenData, clubsData] = await Promise.all([
          meldungenRes.json(),
          disziplinenRes.json(),
          clubsRes.json()
        ]);
        
        // Maps erstellen
        const schuetzenMap = new Map();
        schuetzenData.data?.forEach((s: any) => schuetzenMap.set(s.id, s));
        
        const disziplinenMap = new Map();
        disziplinenData.data?.forEach((d: any) => disziplinenMap.set(d.id, d));
        
        const clubsMap = new Map();
        clubsData.data?.forEach((c: any) => clubsMap.set(c.id, c));
        
        const processedMeldungen = meldungenData.data?.map((m: any) => {
          const schuetze = schuetzenMap.get(m.schuetzeId);
          const disziplin = disziplinenMap.get(m.disziplinId);
          const club = clubsMap.get(getShooterClubId(schuetze));
          
          const processedMeldung = {
            id: m.id,
            schuetzeName: schuetze ? `${schuetze.firstName || schuetze.vorname || ''} ${schuetze.lastName || schuetze.nachname || ''}`.trim() : 'Unbekannt',
            verein: club?.name || 'Unbekannt',
            disziplin: disziplin?.name || 'Unbekannt',
            gender: schuetze?.gender,
            vmErgebnis: m.vmErgebnis,
            lmTeilnahme: m.lmTeilnahme,
            nurVereinsmeisterschaft: m.nurVereinsmeisterschaft
          };
          
          return {
            ...processedMeldung,
            qualifikationStatus: getQualifikationStatus(processedMeldung)
          };
        }) || [];
        
        setMeldungen(processedMeldungen);
        
        // Unique Disziplinen extrahieren
        const uniqueDisziplinen = [...new Set(processedMeldungen.map((m: VMMeldung) => m.disziplin))] as string[];
        setDisziplinen(uniqueDisziplinen);
      }
    } catch (error) {
      logError('Fehler beim Laden:', error);
      setLadeFehler('VM-Meldungen konnten nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  };

  const getQualifikationStatus = (meldung: any): 'ok' | 'fraglich' | 'fehlt' => {
    if (meldung.nurVereinsmeisterschaft && !meldung.vmErgebnis) {
      return 'fehlt';
    }
    
    if (meldung.lmTeilnahme && meldung.vmErgebnis) {
      // Geschlecht aus den Schützendaten (Limits sind nach Herren/Damen getrennt).
      const geschlecht = meldung.gender === 'female' ? 'Damen' : 'Herren';
      const limitKey = `${meldung.disziplin} ${geschlecht}`;
      const limit = qualifikationsLimits[limitKey as keyof typeof qualifikationsLimits];
      
      if (limit && meldung.vmErgebnis.ringe < limit) {
        return 'fraglich';
      }
    }
    
    return 'ok';
  };

  const filterMeldungen = () => {
    let filtered = [...meldungen];
    
    if (selectedDisziplin && selectedDisziplin !== 'alle') {
      filtered = filtered.filter(m => m.disziplin === selectedDisziplin);
    }
    
    if (selectedStatus && selectedStatus !== 'alle') {
      filtered = filtered.filter(m => m.qualifikationStatus === selectedStatus);
    }
    
    setFilteredMeldungen(filtered);
  };

  const exportVMUebersicht = async () => {
    try {
      const XLSX = await import('xlsx');
      
      const worksheetData = [
        ['Schütze', 'Verein', 'Disziplin', 'VM-Ringe', 'VM-Datum', 'LM-Teilnahme', 'Status', 'Bemerkung'],
        ...filteredMeldungen.map(m => [
          m.schuetzeName,
          m.verein,
          m.disziplin,
          m.vmErgebnis?.ringe || '',
          m.vmErgebnis?.datum ? new Date(m.vmErgebnis.datum).toLocaleDateString('de-DE') : '',
          m.lmTeilnahme ? 'Ja' : 'Nein',
          m.qualifikationStatus === 'ok' ? 'OK' : 
          m.qualifikationStatus === 'fraglich' ? 'Fraglich' : 'Fehlt',
          m.vmErgebnis?.bemerkung || ''
        ])
      ];
      
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'VM-Übersicht');
      
      const fileName = `VM_Uebersicht_${new Date().toISOString().split('T')[0]}.xlsx`;
      void speichereExcel(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }), fileName).then(
        () => toast(erfolg('Excel erstellt', `${fileName} ist gespeichert.`)),
        (err) => toast(fehlerMeldung('Excel nicht erstellt', grundAus(err), 'Bitte versuche es noch einmal.'))
      );
    } catch (error) {
      logError('Export-Fehler:', error);
      toast(fehlerMeldung('Excel nicht erstellt', grundAus(error), 'Bitte versuche es noch einmal.'));
    }
  };

  if ((loading && selectedSaison) || authLoading) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="flex items-center justify-center py-10">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mr-3"></div>
          <p>Lade VM-Übersicht...</p>
        </div>
      </div>
    );
  }

  if (!hasKMAccess) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="text-center py-10">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Zugriff verweigert</h1>
          <p className="text-muted-foreground mb-4">Sie haben keine Berechtigung für das KM-System.</p>
          <Link href="/" className="text-primary hover:text-primary/80">← Zur Startseite</Link>
        </div>
      </div>
    );
  }

  const statistiken = {
    gesamt: meldungen.length,
    mitVM: meldungen.filter(m => m.vmErgebnis).length,
    lmTeilnahme: meldungen.filter(m => m.lmTeilnahme).length,
    durchmeldung: meldungen.filter(m => m.nurVereinsmeisterschaft).length,
    probleme: meldungen.filter(m => m.qualifikationStatus !== 'ok').length
  };

  if (ladeFehler) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <FehlerKarte meldung={ladeFehler} onRetry={loadVMMeldungen} />
      </div>
    );
  }
  return (
    <div className="container py-8 max-w-6xl mx-auto">
      <div className="flex items-center gap-4 mb-6">
        <Link href="/km-orga">
          <Button variant="outline">← Zurück</Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold text-primary">🏆 VM-Ergebnisse Übersicht</h1>
          <p className="text-muted-foreground">
            Vereinsmeisterschaft-Ergebnisse und Qualifikationen für die KM
          </p>
        </div>
      </div>

      <Card className="border-2 border-primary bg-primary/5 mb-6">
        <CardContent className="pt-6">
          <div className="space-y-4">
            <div>
              <label className="text-base font-semibold text-gray-800 dark:text-gray-200">🎯 Saison auswählen (Pflichtfeld)</label>
              <select
                value={selectedSaison}
                onChange={(e) => setSelectedSaison(e.target.value)}
                className="w-full mt-2 px-4 py-3 text-lg border-2 border-primary rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                required
              >
                <option value="">🔽 Bitte Saison wählen...</option>
                {saisons.map(saison => (
                  <option key={saison.id} value={saison.id}>
                    {saison.name}
                  </option>
                ))}
              </select>
            </div>
            
            {selectedSaison && (
              <Button onClick={exportVMUebersicht} className="w-full">
                <Download className="h-4 w-4 mr-2" />
                Excel Export
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {!selectedSaison && (
        <Card className="border-orange-200 bg-orange-50">
          <CardContent className="pt-6">
            <div className="text-center py-4">
              <p className="text-orange-800 font-medium mb-2">⚠️ Bitte wählen Sie zuerst eine Saison aus</p>
              <p className="text-sm text-orange-600">Die VM-Übersicht wird erst nach der Saisonauswahl angezeigt.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Statistiken */}
      {selectedSaison && (
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-blue-600">{statistiken.gesamt}</div>
            <div className="text-sm text-muted-foreground">Meldungen</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-green-600">{statistiken.mitVM}</div>
            <div className="text-sm text-muted-foreground">Mit VM-Ergebnis</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-purple-600">{statistiken.lmTeilnahme}</div>
            <div className="text-sm text-muted-foreground">LM-Teilnahme</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-orange-600">{statistiken.durchmeldung}</div>
            <div className="text-sm text-muted-foreground">Durchmeldungen</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-red-600">{statistiken.probleme}</div>
            <div className="text-sm text-muted-foreground">Probleme</div>
          </CardContent>
        </Card>
      </div>
      )}

      {/* Filter */}
      {selectedSaison && (
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-5 w-5" />
            Filter
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-2">Disziplin</label>
              <Select value={selectedDisziplin} onValueChange={setSelectedDisziplin}>
                <SelectTrigger>
                  <SelectValue placeholder="Alle Disziplinen" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alle">Alle Disziplinen</SelectItem>
                  {disziplinen.map(d => (
                    <SelectItem key={d} value={d}>{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Status</label>
              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Alle Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alle">Alle Status</SelectItem>
                  <SelectItem value="ok">OK</SelectItem>
                  <SelectItem value="fraglich">Fraglich</SelectItem>
                  <SelectItem value="fehlt">VM fehlt</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button 
                variant="outline" 
                onClick={() => {
                  setSelectedDisziplin('alle');
                  setSelectedStatus('alle');
                }}
              >
                Filter zurücksetzen
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      )}

      {/* VM-Meldungen Liste */}
      {selectedSaison && (
      <Card>
        <CardHeader>
          <CardTitle>VM-Meldungen ({filteredMeldungen.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredMeldungen.map(meldung => (
              <div key={meldung.id} className="grid grid-cols-12 gap-2 p-3 border rounded-lg items-center">
                <div className="col-span-3">
                  <div className="font-medium">{meldung.schuetzeName}</div>
                  <div className="text-sm text-muted-foreground">{meldung.verein}</div>
                </div>
                <div className="col-span-2">
                  <Badge variant="outline">{meldung.disziplin}</Badge>
                </div>
                <div className="col-span-2">
                  {meldung.vmErgebnis ? (
                    <div>
                      <div className="font-medium text-green-600">
                        🏆 {meldung.vmErgebnis.ringe} Ringe
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(meldung.vmErgebnis.datum).toLocaleDateString('de-DE')}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-red-600">Kein VM-Ergebnis</div>
                  )}
                </div>
                <div className="col-span-2">
                  {meldung.lmTeilnahme && (
                    <Badge variant="secondary" className="text-xs">LM-Teilnahme</Badge>
                  )}
                  {meldung.nurVereinsmeisterschaft && (
                    <Badge variant="outline" className="text-xs mt-1">Durchmeldung</Badge>
                  )}
                </div>
                <div className="col-span-2">
                  {meldung.qualifikationStatus === 'ok' && (
                    <div className="flex items-center gap-1 text-green-600">
                      <CheckCircle className="h-4 w-4" />
                      <span className="text-xs">OK</span>
                    </div>
                  )}
                  {meldung.qualifikationStatus === 'fraglich' && (
                    <div className="flex items-center gap-1 text-orange-600">
                      <AlertTriangle className="h-4 w-4" />
                      <span className="text-xs">Fraglich</span>
                    </div>
                  )}
                  {meldung.qualifikationStatus === 'fehlt' && (
                    <div className="flex items-center gap-1 text-red-600">
                      <AlertTriangle className="h-4 w-4" />
                      <span className="text-xs">VM fehlt</span>
                    </div>
                  )}
                </div>
                <div className="col-span-1">
                  {meldung.vmErgebnis?.bemerkung && (
                    <div className="text-xs text-muted-foreground" title={meldung.vmErgebnis.bemerkung}>
                      💬
                    </div>
                  )}
                </div>
              </div>
            ))}
            {filteredMeldungen.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                Keine Meldungen gefunden
              </div>
            )}
          </div>
        </CardContent>
      </Card>
      )}

      {/* Qualifikations-Hinweise */}
      {selectedSaison && (
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-5 w-5" />
            Qualifikations-Limits (Vorjahr)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            {Object.entries(qualifikationsLimits).map(([disziplin, limit]) => (
              <div key={`limit-${disziplin}`} className="p-2 bg-blue-50 rounded">
                <div className="font-medium">{disziplin}</div>
                <div className="text-blue-600">{limit} Ringe</div>
              </div>
            ))}
          </div>
          <div className="mt-4 text-xs text-muted-foreground">
            * Limits vom Vorjahr als Orientierung. Aktuelle Limits werden später bekannt gegeben.
          </div>
        </CardContent>
      </Card>
      )}
    </div>
  );
}
