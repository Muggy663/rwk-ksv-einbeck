"use client";

import { useState, useEffect } from 'react';
import { formatRingen } from '@/lib/km/vm-ergebnis';
import { logError, logInfo } from '@/lib/utils/secure-logger';
import { getShooterClubId } from '@/lib/utils/altersklassen';
import { istMeldeschlussAbgelaufen, sortiereSaisons } from '@/lib/utils/km-meldeschluss';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { erfolg, fehler, grundAus } from '@/lib/ui/rueckmeldung';
import { useKMAuth } from '@/hooks/useKMAuth';
import { useClubContext } from '@/contexts/ClubContext';
import Link from 'next/link';
import { authFetch } from '@/lib/auth/authFetch';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { fehlertextAusAntwort } from '@/lib/km/api-fehler';
import { loescheMeldung, loeschenMitMannschaftText } from '@/lib/km/meldung-loeschen';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

/** Name aus Vorname + Nachname, sonst das Feld "name". */
function schuetzenName(s: { firstName?: string; lastName?: string; name?: string } | undefined | null): string {
  if (!s) return 'Unbekannt';
  const voll = [s.firstName, s.lastName].filter((x) => typeof x === 'string' && x.trim()).join(' ').trim();
  return voll || s.name || 'Unbekannt';
}

export default function KMUebersicht() {
  const { toast } = useToast();
  const { hasKMAccess, loading: authLoading, userPermission, userClubIds, isKMAdmin, isKMOrganisator } = useKMAuth();
  useClubContext();
  const [selectedClubId, setSelectedClubId] = useState('');
  const [selectedSaison, setSelectedSaison] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingMeldung, setEditingMeldung] = useState<string | null>(null);
  const [editData, setEditData] = useState<any>({});
  const [loeschFrage, setLoeschFrage] = useState<{ meldungId: string; name: string; teams: Array<{ id: string; name: string }> } | null>(null);
  const [saisons, setSaisons] = useState<Array<{ id: string; jahr?: number; meldeschluss?: string; [key: string]: any }>>([]);
  const [data, setData] = useState<{
    meldungen: any[];
    schuetzen: Array<{ id: string; name?: string; birthYear?: number; gender?: string; [key: string]: any }>;
    disziplinen: Array<{ id: string; name?: string; [key: string]: any }>;
    clubs: Array<{ id: string; name?: string; [key: string]: any }>;
  }>({
    meldungen: [],
    schuetzen: [],
    disziplinen: [],
    clubs: []
  });
  const [loading, setLoading] = useState(true);
  const [status] = useState({
    meldungen: 'loading',
    schuetzen: 'loading',
    disziplinen: 'loading',
    clubs: 'loading'
  });

  useEffect(() => {
    if (hasKMAccess && !authLoading) {
      loadSaisons();
      // Meldungen erst laden, wenn eine Saison gewählt ist — sonst würde die
      // API alle Meldungen des Jahres liefern (ungefilterter Zwischenstand).
      if (selectedSaison) {
        loadData();
      } else {
        // Keine Saison gewählt: Ladeanzeige beenden, damit die Auswahl erscheint.
        setLoading(false);
      }
    }
  }, [hasKMAccess, authLoading, selectedClubId, selectedSaison]);

  const loadSaisons = async () => {
    try {
      const response = await fetch('/api/km/saisons');
      if (response.ok) {
        const data = await response.json();
        setSaisons((data.data || []).sort((a: { jahr?: number }, b: { jahr?: number }) => (b.jahr || 0) - (a.jahr || 0)));
        // Keine automatische Auswahl - Benutzer muss bewusst wählen
      }
    } catch (error) {
      logError('Fehler beim Laden der Saisons:', error);
      toast(fehler('Saisons nicht geladen', grundAus(error), 'Bitte lade die Seite neu.'));
    }
  };

  const loadData = async () => {
    // Ohne gewählte Saison nicht laden (verhindert ungefilterten Zwischenstand).
    // Ladeanzeige aber beenden, damit die Saison-Auswahl sichtbar wird.
    if (!selectedSaison) {
      setLoading(false);
      return;
    }
    try {
      // Admin und KM-Orga sehen alle Meldungen, alle anderen nur die ihrer Vereine.
      const istOrga = isKMAdmin || isKMOrganisator || userPermission?.role === 'admin' || userPermission?.role === 'km_organisator';
      
      setLoadError(null);

      // Meldungen der gewählten Saison (die API löst die Saison selbst auf, kein festes Jahr nötig)
      const meldungenRes = await authFetch(`/api/km/meldungen?saison=${encodeURIComponent(selectedSaison)}`);
      if (!meldungenRes.ok) {
        throw new Error(await fehlertextAusAntwort(meldungenRes));
      }
      const meldungenData = await meldungenRes.json();
      const allMeldungen: any[] = meldungenData.data || [];

      // Schützen direkt aus Firebase (Fehler statt leerer Liste bei fehlender Verbindung)
      const { collection, query, orderBy } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase/config');

      const shootersSnapshot = await getDocsRobust(query(collection(db, 'shooters'), orderBy('lastName', 'asc')));
      const allSchuetzen = shootersSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Array<{ id: string; name?: string; birthYear?: number; gender?: string; [key: string]: any }>;
      // Client-seitige Filterung
      let filteredMeldungen = allMeldungen;
      let filteredSchuetzen = allSchuetzen;
      
      if (!istOrga) {
        // Wie der Server: Verein des Schützen muss einer der eigenen Vereine sein.
        // Ohne Vereine wird nichts angezeigt.
        filteredSchuetzen = allSchuetzen.filter((s: any) => {
          const clubId = getShooterClubId(s);
          return !!clubId && userClubIds.includes(clubId);
        });
        
        // Filtere Meldungen basierend auf gefilterten Schützen
        const allowedSchuetzenIds = filteredSchuetzen.map(s => s.id);
        filteredMeldungen = allMeldungen.filter((m: any) => allowedSchuetzenIds.includes(m.schuetzeId));
        
        // Zusätzliche Filterung nach ausgewähltem Verein
        if (selectedClubId) {
          filteredSchuetzen = filteredSchuetzen.filter((s: any) => {
            return getShooterClubId(s) === selectedClubId;
          });
          
          const selectedSchuetzenIds = filteredSchuetzen.map(s => s.id);
          filteredMeldungen = filteredMeldungen.filter((m: any) => selectedSchuetzenIds.includes(m.schuetzeId));
        }
      }
      
      setData(prev => ({ ...prev, meldungen: filteredMeldungen, schuetzen: filteredSchuetzen }));
      
      // 3. Lade Disziplinen
      try {
        const disziplinenRes = await fetch('/api/km/disziplinen');
        if (disziplinenRes.ok) {
          const disziplinenData = await disziplinenRes.json();
          logInfo('Geladene Disziplinen:', { data: disziplinenData.data?.length || 0 });
          setData(prev => ({ ...prev, disziplinen: disziplinenData.data || [] }));
        }
      } catch (error) {
        logError('Fehler beim Laden der Disziplinen:', error);
      }
      
      // 4. Lade Vereine
      try {
        const clubsRes = await fetch('/api/clubs');
        if (clubsRes.ok) {
          const clubsData = await clubsRes.json();
          setData(prev => ({ ...prev, clubs: clubsData.data || [] }));
        }
      } catch (error) {
        logError('Fehler beim Laden der Vereine:', error);
        toast(fehler('Vereine nicht geladen', grundAus(error), 'Bitte lade die Seite neu.'));
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Daten konnten nicht geladen werden';
      setLoadError(text);
      toast(fehler('Daten nicht geladen', text, 'Bitte lade die Seite neu.'));
    } finally {
      setLoading(false);
    }
  };

  const loescheMitAbfrage = async (meldungId: string, name: string, ausMannschaftEntfernen: boolean) => {
    try {
      const ergebnis = await loescheMeldung(authFetch, meldungId, ausMannschaftEntfernen);
      if (ergebnis.art === 'geloescht') {
        toast(erfolg('Meldung gelöscht', ausMannschaftEntfernen ? `Die Meldung von ${name} ist gelöscht und aus der Mannschaft entfernt.` : `Die Meldung von ${name} ist gelöscht.`));
        // Sofort aus State entfernen für schnelles UI-Feedback
        setData(prev => ({ ...prev, meldungen: prev.meldungen.filter((m: any) => m.id !== meldungId) }));
      } else if (ergebnis.art === 'in-mannschaft') {
        setLoeschFrage({ meldungId, name, teams: ergebnis.teams });
      } else {
        toast(fehler('Meldung nicht gelöscht', ergebnis.text, 'Bitte versuche es noch einmal.'));
      }
    } catch (error) {
      toast(fehler('Meldung nicht gelöscht', grundAus(error, 'Keine Verbindung zum Server.'), 'Bitte versuche es noch einmal.'));
    }
  };

  if (authLoading || loading) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="flex items-center justify-center py-10">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
            <p>Lade KM-Übersicht...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!hasKMAccess) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="text-center py-10">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Zugriff verweigert</h1>
          <p className="text-gray-600 mb-4">
            Sie haben keine Berechtigung für den KM-Bereich.
          </p>
        </div>
      </div>
    );
  }

  // Sortierung: Disziplin (SPO-Nummer numerisch, dann Name), danach Schütze (Nachname, Vorname)
  const vergleicheDisziplin = (a: any, b: any): number => {
    const na = parseFloat(String(a?.spoNummer ?? ''));
    const nb = parseFloat(String(b?.spoNummer ?? ''));
    const aOk = !Number.isNaN(na);
    const bOk = !Number.isNaN(nb);
    if (aOk && bOk && na !== nb) return na - nb;
    if (aOk !== bOk) return aOk ? -1 : 1;
    return String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'de');
  };
  const disziplinZuMeldung = (m: any) =>
    data.disziplinen.find((d: any) => d.id === m.disziplinId) ||
    (m.spoNummer ? data.disziplinen.find((d: any) => d.spoNummer === m.spoNummer) : undefined) ||
    { spoNummer: m.spoNummer, name: '' };
  const schuetzeSortKey = (m: any) => {
    const s: any = data.schuetzen.find((x: any) => x.id === m.schuetzeId);
    return `${s?.lastName ?? s?.name ?? ''} ${s?.firstName ?? ''}`.trim();
  };
  const sortierteMeldungen = [...data.meldungen].sort((a: any, b: any) =>
    vergleicheDisziplin(disziplinZuMeldung(a), disziplinZuMeldung(b)) ||
    schuetzeSortKey(a).localeCompare(schuetzeSortKey(b), 'de')
  );

  const stats = {
    totalMeldungen: data.meldungen.length,
    totalSchuetzen: data.schuetzen.length,
    totalDisziplinen: data.disziplinen.length,
    totalClubs: data.clubs.length,
    lmMeldungen: data.meldungen.filter((m: any) => m.lmTeilnahme).length,
    vmErgebnisse: data.meldungen.filter((m: any) => m.vmErgebnis).length
  };

  return (
    <div className="container py-8 max-w-6xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-4 mb-4">
          <Link href="/km">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Zurück zu KM
            </Button>
          </Link>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-primary">📊 KM-Übersicht</h1>
          <p className="text-muted-foreground">
            {userPermission?.role === 'admin' 
              ? 'Statistiken und Übersicht der Kreismeisterschaften'
              : `Ihre Meldungen für die Kreismeisterschaften`
            }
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
                {sortiereSaisons(saisons).map(saison => {
                  // In der Übersicht bleiben abgelaufene Saisons wählbar (Ansehen
                  // alter Meldungen), werden aber als abgelaufen gekennzeichnet.
                  const abgelaufen = istMeldeschlussAbgelaufen(saison);
                  return (
                    <option key={saison.id} value={saison.id}>
                      {saison.name}{saison.disziplinTyp ? ` (${saison.disziplinTyp})` : ''}{abgelaufen ? ' — abgelaufen' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {!selectedSaison && (
        <Card className="border-orange-200 bg-orange-50 mb-6">
          <CardContent className="pt-6">
            <div className="text-center py-4">
              <p className="text-orange-800 font-medium mb-2">⚠️ Bitte wählen Sie zuerst eine Saison aus</p>
              <p className="text-sm text-orange-600">Die Übersicht wird erst nach der Saisonauswahl angezeigt.</p>
            </div>
          </CardContent>
        </Card>
      )}
      
      {selectedSaison && userClubIds.length > 1 && (
        <div className="flex items-center gap-2 mb-6">
          <label className="text-sm font-medium">Verein:</label>
          <select 
            value={selectedClubId} 
            onChange={(e) => setSelectedClubId(e.target.value)}
            className="border rounded px-3 py-1"
          >
            <option value="">Alle Vereine</option>
            {userClubIds.map(clubId => {
              const club = data.clubs.find(c => c.id === clubId);
              return club ? (
                <option key={club.id} value={club.id}>{club.name}</option>
              ) : null;
            })}
          </select>
        </div>
      )}

      {selectedSaison && loadError && (
        <Card className="border-red-200 bg-red-50 mb-6">
          <CardContent className="pt-6">
            <p className="text-red-800 font-medium mb-1">Meldungen konnten nicht geladen werden</p>
            <p className="text-sm text-red-700 mb-3">{loadError}</p>
            <Button size="sm" onClick={() => { setLoading(true); loadData(); }}>Erneut versuchen</Button>
          </CardContent>
        </Card>
      )}

      {selectedSaison && !loadError && (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-blue-600">{stats.totalMeldungen}</div>
            <div className="text-sm text-gray-600">Gesamtmeldungen</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-green-600">{stats.lmMeldungen}</div>
            <div className="text-sm text-gray-600">LM-Meldungen</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-purple-600">{stats.vmErgebnisse}</div>
            <div className="text-sm text-gray-600">VM-Ergebnisse</div>
          </CardContent>
        </Card>
      </div>
      )}

      {selectedSaison && !loadError && (
      <div className={`grid grid-cols-1 ${userPermission?.role === 'admin' ? 'md:grid-cols-2' : ''} gap-6`}>
        {userPermission?.role === 'admin' && (
          <Card>
            <CardHeader>
              <CardTitle>System Status</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span>Meldungen API:</span>
                  <span className={status.meldungen === '200' ? 'text-green-600' : 'text-red-600'}>
                    {status.meldungen === '200' ? '✅ OK' : '❌ Fehler'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Schützen API:</span>
                  <span className={status.schuetzen === '200' ? 'text-green-600' : 'text-red-600'}>
                    {status.schuetzen === '200' ? '✅ OK' : '❌ Fehler'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Disziplinen API:</span>
                  <span className={status.disziplinen === '200' ? 'text-green-600' : 'text-red-600'}>
                    {status.disziplinen === '200' ? '✅ OK' : '❌ Fehler'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Vereine API:</span>
                  <span className={status.clubs === '200' ? 'text-green-600' : 'text-red-600'}>
                    {status.clubs === '200' ? '✅ OK' : '❌ Fehler'}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{userPermission?.role === 'admin' ? 'Disziplinen-Statistik' : 'Ihre Meldungen nach Disziplinen'}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.disziplinen
                .map((disziplin: any) => ({
                  ...disziplin,
                  count: data.meldungen.filter((m: any) => m.disziplinId === disziplin.id).length
                }))
                .filter((disziplin: any) => disziplin.count > 0)
                .sort((a: any, b: any) => vergleicheDisziplin(a, b))
                .map((disziplin: any) => (
                  <div key={disziplin.id} className="flex justify-between">
                    <span className="text-sm">{disziplin.spoNummer} - {disziplin.name}</span>
                    <span className="font-medium">{disziplin.count}</span>
                  </div>
                ))}
              {data.disziplinen.filter((d: any) => 
                data.meldungen.filter((m: any) => m.disziplinId === d.id).length > 0
              ).length === 0 && (
                <p className="text-sm text-gray-500">Noch keine Meldungen vorhanden</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
      )}

      {/* Meldungen-Tabelle */}
      {selectedSaison && !loadError && (
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Ihre Meldungen ({data.meldungen.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {data.meldungen.length > 0 ? (
            <div className="space-y-3">
              {sortierteMeldungen.map((meldung: any) => {
                const schuetze = data.schuetzen.find((s: any) => s.id === meldung.schuetzeId);
                const disziplin = data.disziplinen.find((d: any) => d.id === meldung.disziplinId);
                
                // Fallback: Suche nach spoNummer wenn ID nicht gefunden
                const disziplinFallback = !disziplin && meldung.spoNummer 
                  ? data.disziplinen.find((d: any) => d.spoNummer === meldung.spoNummer)
                  : null;
                
                // Gespeicherte Altersklasse der Meldung anzeigen (keine lokale Neuberechnung).
                const altersklasse = meldung.altersklasse || 'Keine Klasse gespeichert';
                
                return (
                  <div key={meldung.id} className="border rounded-lg p-4 bg-white hover:bg-gray-50">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex-1">
                        <div className="font-medium text-lg">{schuetzenName(schuetze)}</div>
                        <div className="text-sm text-gray-600">
                          {(disziplin || disziplinFallback) ? 
                            `${(disziplin || disziplinFallback)!.spoNummer} - ${(disziplin || disziplinFallback)!.name}` : 
                            `Disziplin-ID: ${meldung.disziplinId} (nicht gefunden)`
                          }
                        </div>
                        <div className="text-sm font-medium text-blue-600">{altersklasse}</div>
                      </div>
                      
                      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                        <div className="flex gap-4 text-sm">
                          <div>
                            <span className="text-gray-500">LM:</span>
                            {editingMeldung === meldung.id ? (
                              <input
                                type="checkbox"
                                checked={editData.lmTeilnahme || false}
                                onChange={(e) => setEditData((prev: any) => ({...prev, lmTeilnahme: e.target.checked}))}
                                className="ml-1"
                              />
                            ) : (
                              <span className="ml-1 font-medium">{meldung.lmTeilnahme ? '✓' : '-'}</span>
                            )}
                          </div>
                          <div>
                            <span className="text-gray-500">VM:</span>
                            {editingMeldung === meldung.id ? (
                              <input
                                type="text"
                                inputMode="decimal"
                                value={editData.vmRinge || ''}
                                onChange={(e) => setEditData((prev: any) => ({...prev, vmRinge: e.target.value}))}
                                className="ml-1 w-16 p-1 border rounded text-xs"
                              />
                            ) : (
                              <span className="ml-1 font-medium">{formatRingen(meldung.vmErgebnis?.ringe) || '-'}</span>
                            )}
                          </div>
                        </div>
                        
                        <div className="flex flex-col sm:flex-row gap-2">
                          {editingMeldung === meldung.id ? (
                            <>
                              <Button 
                                size="sm" 
                                onClick={async () => {
                                  try {
                                    const updateData = {
                                      lmTeilnahme: editData.lmTeilnahme,
                                      anmerkung: editData.anmerkung,
                                      vmErgebnis: editData.vmRinge ? {
                                        ringe: String(editData.vmRinge).trim(), // Text: der Server wandelt Komma/Punkt (Zehntel) in eine Zahl
                                        datum: meldung.vmErgebnis?.datum || new Date(),
                                        bemerkung: meldung.vmErgebnis?.bemerkung || ''
                                      } : meldung.vmErgebnis
                                    };
                                    const res = await authFetch(`/api/km/meldungen/${meldung.id}`, {
                                      method: 'PUT',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify(updateData)
                                    });
                                    if (res.ok) {
                                      toast(erfolg('Meldung geändert', `Die Meldung von ${schuetzenName(schuetze)} ist gespeichert.`));
                                      setEditingMeldung(null);
                                      setEditData({});
                                      loadData();
                                    } else {
                                      toast(fehler('Meldung nicht geändert', await fehlertextAusAntwort(res), 'Bitte versuche es noch einmal.'));
                                    }
                                  } catch (error) {
                                    toast(fehler('Meldung nicht geändert', grundAus(error, 'Keine Verbindung zum Server.'), 'Bitte versuche es noch einmal.'));
                                  }
                                }}
                                className="w-full sm:w-auto"
                              >
                                Speichern
                              </Button>
                              <Button 
                                size="sm" 
                                variant="outline"
                                onClick={() => {
                                  setEditingMeldung(null);
                                  setEditData({});
                                }}
                                className="w-full sm:w-auto"
                              >
                                Abbrechen
                              </Button>
                            </>
                          ) : (() => {
                            // Prüfe Meldeschluss
                            let isExpired = false;
                            
                            const saison = saisons.find(s => s.id === selectedSaison);
                            isExpired = istMeldeschlussAbgelaufen(saison);
                            
                            const canEdit = !isExpired || userPermission?.role === 'admin' || userPermission?.role === 'km_organisator';
                            
                            return (
                              <>
                                {isExpired && (
                                  <Badge variant="outline" className="w-full sm:w-auto justify-center border-amber-300 bg-amber-50 text-amber-700">
                                    ⏳ Meldeschluss abgelaufen{canEdit ? ' (nur Orga/Admin)' : ''}
                                  </Badge>
                                )}
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  disabled={!canEdit}
                                  onClick={() => {
                                    setEditingMeldung(meldung.id);
                                    setEditData({
                                      lmTeilnahme: meldung.lmTeilnahme,
                                      vmRinge: formatRingen(meldung.vmErgebnis?.ringe),
                                      anmerkung: meldung.anmerkung || ''
                                    });
                                  }}
                                  className="w-full sm:w-auto"
                                  title={!canEdit ? 'Meldeschluss abgelaufen - nur Admin/KM-Orga kann bearbeiten' : ''}
                                >
                                  Bearbeiten
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="destructive"
                                  disabled={!canEdit}
                                  onClick={async () => {
                                    if (confirm('Meldung wirklich löschen?')) {
                                      await loescheMitAbfrage(meldung.id, schuetzenName(schuetze), false);
                                    }
                                  }}
                                  className="w-full sm:w-auto"
                                  title={!canEdit ? 'Meldeschluss abgelaufen - nur Admin/KM-Orga kann löschen' : ''}
                                >
                                  Löschen
                                </Button>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                    
                    {(meldung.anmerkung || editingMeldung === meldung.id) && (
                      <div className="mt-3 pt-3 border-t">
                        <div className="text-sm">
                          <span className="text-gray-500">Anmerkung:</span>
                          {editingMeldung === meldung.id ? (
                            <input
                              type="text"
                              value={editData.anmerkung || ''}
                              onChange={(e) => setEditData((prev: any) => ({...prev, anmerkung: e.target.value}))}
                              className="ml-2 flex-1 p-1 border rounded text-sm w-full mt-1"
                              placeholder="Anmerkung eingeben..."
                            />
                          ) : (
                            <span className="ml-2">{meldung.anmerkung}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-center py-8 text-gray-500">Noch keine Meldungen vorhanden</p>
          )}
        </CardContent>
      </Card>
      )}

      <Dialog open={!!loeschFrage} onOpenChange={(offen) => { if (!offen) setLoeschFrage(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Meldung löschen?</DialogTitle>
            <DialogDescription>
              {loeschFrage ? loeschenMitMannschaftText(loeschFrage.name, loeschFrage.teams) : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setLoeschFrage(null)}>Abbrechen</Button>
            <Button variant="destructive" onClick={() => { if (loeschFrage) { const f = loeschFrage; setLoeschFrage(null); loescheMitAbfrage(f.meldungId, f.name, true); } }}>
              Löschen und entfernen
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
