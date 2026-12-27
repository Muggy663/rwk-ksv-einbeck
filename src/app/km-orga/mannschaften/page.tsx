"use client";

import { useState, useEffect, useRef, type DragEvent } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { authFetch } from '@/lib/auth/authFetch';
import { ermittleEinzelklasse, getShooterClubId } from '@/lib/utils/altersklassen';
import { ermittleKandidaten, MANNSCHAFT_MAX_SCHUETZEN } from '@/lib/km/mannschaft-bearbeiten';
import { istUeberfuellt } from '@/lib/km/mannschaft-verschieben';
import { useToast } from '@/hooks/use-toast';
import { erfolg, fehler, info, anzahlText } from '@/lib/ui/rueckmeldung';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { istMeldeschlussAbgelaufen, sortiereSaisons } from '@/lib/utils/km-meldeschluss';
import { useKMAuth } from '@/hooks/useKMAuth';

export default function KMAdminMannschaften() {
  const { hasFullAccess, loading: authLoading } = useKMAuth();
  const { toast } = useToast();
  const [editingTeam, setEditingTeam] = useState<string | null>(null);
  const [neuVerein, setNeuVerein] = useState('');
  const [neuDisziplin, setNeuDisziplin] = useState('');
  const [speichert, setSpeichert] = useState(false);
  const [mannschaften, setMannschaften] = useState<any[]>([]);
  const [schuetzen, setSchuetzen] = useState<any[]>([]);
  const [disziplinen, setDisziplinen] = useState<any[]>([]);
  const [clubs, setClubs] = useState<any[]>([]);
  const [meldungen, setMeldungen] = useState<any[]>([]);
  const [altersklassen, setAltersklassen] = useState<any[]>([]);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [saisonFehler, setSaisonFehler] = useState<string | null>(null);
  const festHinweisGezeigt = useRef(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ verein: '', disziplin: '' });
  const [saisons, setSaisons] = useState<any[]>([]);
  const [selectedSaison, setSelectedSaison] = useState('');

  useEffect(() => {
    if (hasFullAccess && !authLoading) {
      loadSaisons();
    }
  }, [hasFullAccess, authLoading]);

  useEffect(() => {
    if (selectedSaison && selectedSaison !== '') {
      loadData();
    } else {
      setLoading(false);
    }
  }, [selectedSaison]);

  const loadSaisons = async () => {
    setSaisonFehler(null);
    try {
      const response = await fetch('/api/km/saisons');
      if (!response.ok) throw new Error('Status ' + response.status);
      const data = await response.json();
      setSaisons(data.data || []);
    } catch (error) {
      logError('Fehler beim Laden der Saisons:', error);
      setSaisons([]);
      setSaisonFehler('Die Saisons konnten nicht geladen werden.');
    }
  };

  // Altersklasse: bei der Meldung gespeichert (Single Source of Truth), sonst datengetrieben
  // aus km_altersklassen mit Saisonjahr (Alter = Saisonjahr - Geburtsjahr). Keine lokale Altersleiter.
  const getAltersklasseForSchuetze = (schuetze: any, disziplin: any) => {
    const meldung = meldungen.find(m => m.schuetzeId === schuetze?.id && m.disziplinId === disziplin?.id);
    if (meldung?.altersklasse) return meldung.altersklasse as string;
    const saisonJahr = Number(saisons.find(s => s.id === selectedSaison)?.jahr);
    if (!saisonJahr) return 'Unbekannt';
    return (
      ermittleEinzelklasse({
        birthYear: schuetze?.birthYear,
        gender: schuetze?.gender,
        auflage: !!disziplin?.auflage,
        spoNummer: disziplin?.spoNummer,
        saisonJahr,
        altersklassen,
        altersgenehmigung: !!schuetze?.sondergenehmigung
      }) || 'Unbekannt'
    );
  };  const checkMannschaftsregeln = (teamSchuetzen: any[], disziplin: any) => {
    const klassen = teamSchuetzen.map(s => getAltersklasseForSchuetze(s, disziplin));
    const uniqueKlassen = [...new Set(klassen)];
    
    // Luftpistole: Alle Herren/Damen-Klassen müssen gleich sein
    if (disziplin?.name?.toLowerCase().includes('luftpistole') && !disziplin?.name?.toLowerCase().includes('auflage')) {
      const herrenKlassen = uniqueKlassen.filter(k => k.includes('Herren'));
      const damenKlassen = uniqueKlassen.filter(k => k.includes('Damen'));
      
      if (herrenKlassen.length > 1 || damenKlassen.length > 1) {
        return { valid: false, message: '❌ Luftpistole: Herren/Damen-Klassen müssen jeweils einzeln sein (z.B. nur Herren I oder nur Damen II)' };
      }
    }
    
    return { valid: true, message: '' };
  };

  const calculateWettkampfklassen = (teamSchuetzen: any[], disziplinId: string) => {
    const disziplin = disziplinen.find(d => d.id === disziplinId);
    return teamSchuetzen.map(schuetze => getAltersklasseForSchuetze(schuetze, disziplin));
  };

  const loadData = async () => {
    if (!selectedSaison) {
      setLoading(false);
      return;
    }
    
    setLoading(true);
    setLadeFehler(null);
    try {
      // Lade Schützen direkt aus Firebase
      const { collection, query, orderBy } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase/config');
      const { getDocsRobust } = await import('@/lib/firebase/get-docs-robust');
      
      const [mannschaftenRes, shootersSnapshot, disziplinenRes, clubsRes, meldungenRes, altersklassenRes] = await Promise.all([
        authFetch(`/api/km/mannschaften?saison=${selectedSaison}`),
        getDocsRobust(query(collection(db, 'shooters'), orderBy('lastName', 'asc'))),
        fetch('/api/km/disziplinen'),
        fetch('/api/clubs'),
        authFetch(`/api/km/meldungen?saison=${selectedSaison}`),
        fetch('/api/km/altersklassen')
      ]);
      
      if (!mannschaftenRes.ok || !disziplinenRes.ok || !clubsRes.ok || !meldungenRes.ok || !altersklassenRes.ok) {
        throw new Error('Antwort der API unvollständig');
      }
      const schuetzenData = shootersSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      if (mannschaftenRes.ok) {
        const data = await mannschaftenRes.json();
        setMannschaften(data.data || []);
      }

      setSchuetzen(schuetzenData);

      if (disziplinenRes.ok) {
        const data = await disziplinenRes.json();
        setDisziplinen(data.data || []);
      }

      if (clubsRes.ok) {
        const data = await clubsRes.json();
        setClubs(data.data || []);
      }

      if (altersklassenRes.ok) {
        const data = await altersklassenRes.json();
        setAltersklassen(data.data || []);
      }

      if (meldungenRes.ok) {
        const data = await meldungenRes.json();
        setMeldungen(data.data || []);
      }

    } catch (error) {
      logError('Fehler beim Laden der Mannschaften-Daten:', error);
      setLadeFehler('Schützen, Mannschaften oder Meldungen konnten nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  };

  const filteredMannschaften = mannschaften.filter(mannschaft => {
    if (filter.verein && mannschaft.vereinId !== filter.verein) return false;
    if (filter.disziplin && mannschaft.disziplinId !== filter.disziplin) return false;
    return true;
  });

  const anfrage = async (url: string, init: RequestInit): Promise<{ ok: boolean; fehler?: string; fixiert?: boolean; warnungen?: string[] }> => {
    try {
      const response = await authFetch(url, { ...init, headers: { 'Content-Type': 'application/json' } });
      const result = await response.json().catch(() => ({}));
      return response.ok
        ? { ok: true, fixiert: result?.fixiert, warnungen: Array.isArray(result?.warnungen) ? result.warnungen : [] }
        : { ok: false, fehler: result?.error || 'Das hat nicht geklappt.' };
    } catch {
      return { ok: false, fehler: 'Keine Verbindung. Bitte später erneut versuchen.' };
    }
  };

  const updateMannschaft = async (mannschaftId: string, neueIds: string[]) => {
    const vorher = mannschaften;
    setMannschaften(prev => prev.map(m => (m.id === mannschaftId ? { ...m, schuetzenIds: neueIds } : m)));
    const r = await anfrage(`/api/km/mannschaften/${mannschaftId}`, { method: 'PUT', body: JSON.stringify({ schuetzenIds: neueIds }) });
    if (r.ok) {
      const warn = r.warnungen && r.warnungen.length > 0 ? ` Hinweis: ${r.warnungen.join(' ')}` : '';
      toast(erfolg('Mannschaft gespeichert', `Die Mannschaft hat jetzt ${anzahlText(neueIds.length, 'Schütze', 'Schützen')}.${warn}`));
      if (r.fixiert === true) {
        const warSchonFest = vorher.find(m => m.id === mannschaftId)?.fixiert === true;
        setMannschaften(prev => prev.map(m => (m.id === mannschaftId ? { ...m, fixiert: true } : m)));
        if (!warSchonFest && !festHinweisGezeigt.current) {
          festHinweisGezeigt.current = true;
          toast(info('Mannschaft ist jetzt fest', "Diese Mannschaft ist jetzt fest und wird beim automatischen Bilden nicht überschrieben. Mit 'Lösen' gibst du sie wieder frei."));
        }
      }
    } else {
      setMannschaften(vorher);
      toast(fehler('Mannschaft nicht gespeichert', r.fehler, 'Deine Änderung wurde zurückgenommen.'));
    }
  };

  // ---- Schützen per Drag-and-drop (oder Auswahlfeld) zwischen Mannschaften verschieben ----
  const [ziehend, setZiehend] = useState<{ schuetzeId: string; vonId: string; vereinId: string; disziplinId: string } | null>(null);
  const [dropZiel, setDropZiel] = useState<string | null>(null);
  const [verschiebt, setVerschiebt] = useState(false);

  const darfAblegen = (m: any): boolean =>
    !!ziehend && !verschiebt && m.id !== ziehend.vonId &&
    m.vereinId === ziehend.vereinId && m.disziplinId === ziehend.disziplinId;

  const verschiebeSchuetze = async (schuetzeId: string, vonId: string, nachId: string) => {
    if (verschiebt) return;
    const s: any = schuetzen.find(x => x.id === schuetzeId);
    const name = s ? (s.firstName && s.lastName ? `${s.firstName} ${s.lastName}` : s.name || 'Der Schütze') : 'Der Schütze';
    setVerschiebt(true);
    try {
      const response = await authFetch('/api/km/mannschaften/verschieben', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schuetzeId, vonId, nachId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(fehler('Schütze nicht verschoben', result?.error || 'Das Verschieben hat nicht geklappt.', 'Es wurde nichts geändert.'));
        loadData();
        return;
      }
      setMannschaften(prev => prev.map(m => {
        if (m.id === vonId && Array.isArray(result.von)) return { ...m, schuetzenIds: result.von, fixiert: true };
        if (m.id === nachId && Array.isArray(result.nach)) return { ...m, schuetzenIds: result.nach, fixiert: true };
        return m;
      }));
      const warnungen: string[] = Array.isArray(result.warnungen) ? result.warnungen : [];
      if (Array.isArray(result.nach) && istUeberfuellt(result.nach)) {
        toast({
          title: 'Mannschaft überfüllt',
          description: `${name} ist verschoben. Die Mannschaft hat jetzt ${result.nach.length} statt ${MANNSCHAFT_MAX_SCHUETZEN} Schützen. Bitte ziehe einen Schützen wieder heraus.`,
          variant: 'destructive',
        });
      } else {
        toast(erfolg('Schütze verschoben', `${name} ist jetzt in der anderen Mannschaft.${warnungen.length > 0 ? ` Hinweis: ${warnungen.join(' ')}` : ''} Die beiden Mannschaften sind jetzt fest.`));
      }
    } catch {
      toast(fehler('Schütze nicht verschoben', 'Keine Verbindung zum Server.', 'Es wurde nichts geändert.'));
      loadData();
    } finally {
      setVerschiebt(false);
      setZiehend(null);
      setDropZiel(null);
    }
  };

  const startZiehen = (e: DragEvent, schuetzeId: string, m: any) => {
    if (verschiebt) { e.preventDefault(); return; }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', schuetzeId);
    setZiehend({ schuetzeId, vonId: m.id, vereinId: m.vereinId, disziplinId: m.disziplinId });
  };

  const toggleFest = async (m: any) => {
    const neu = !m.fixiert;
    const r = await anfrage(`/api/km/mannschaften/${m.id}`, { method: 'PUT', body: JSON.stringify({ fixiert: neu }) });
    if (r.ok) {
      setMannschaften(prev => prev.map(x => (x.id === m.id ? { ...x, fixiert: neu } : x)));
      toast(erfolg(neu ? 'Mannschaft ist jetzt fest' : 'Mannschaft ist wieder frei', neu ? 'Beim automatischen Bilden bleibt diese Mannschaft unverändert.' : 'Diese Mannschaft wird beim nächsten automatischen Bilden wieder neu zusammengestellt.'));
    } else toast(fehler(neu ? 'Mannschaft nicht fest gesetzt' : 'Mannschaft nicht gelöst', r.fehler, 'Bitte versuche es noch einmal.'));
  };

  // Schütze steht im Team, ist aber für diese Disziplin nicht (mehr) gemeldet
  const nichtGemeldet = (schuetzeId: string, disziplinId: string) =>
    !meldungen.some(m => m.schuetzeId === schuetzeId && m.disziplinId === disziplinId);

  const loescheMannschaft = async (m: any, name: string) => {
    if (!window.confirm(m.fixiert ? `${name} ist FEST. Wirklich löschen?` : `${name} wirklich löschen?`)) return;
    const r = await anfrage(`/api/km/mannschaften/${m.id}`, { method: 'DELETE' });
    if (r.ok) {
      setMannschaften(prev => prev.filter(x => x.id !== m.id));
      if (editingTeam === m.id) setEditingTeam(null);
      toast(erfolg('Mannschaft gelöscht', `${name} wurde gelöscht.`));
    } else toast(fehler('Mannschaft nicht gelöscht', r.fehler, 'Bitte versuche es noch einmal.'));
  };

  const legeMannschaftAn = async () => {
    if (!neuVerein || !neuDisziplin || !selectedSaison || speichert) return;
    setSpeichert(true);
    const r = await anfrage('/api/km/mannschaften', {
      method: 'POST',
      body: JSON.stringify({ vereinId: neuVerein, disziplinId: neuDisziplin, wettkampfklassen: ['Unbekannt'], schuetzenIds: [], name: 'Neue Mannschaft', saison: selectedSaison }),
    });
    setSpeichert(false);
    if (r.ok) {
      toast(erfolg('Mannschaft angelegt', 'Die leere Mannschaft ist da. Mit „Bearbeiten“ kannst du Schützen hinzufügen.'));
      await loadData();
    } else toast(fehler('Mannschaft nicht angelegt', r.fehler, 'Bitte versuche es noch einmal.'));
  };

  if (ladeFehler && !loading) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <FehlerKarte meldung={ladeFehler} onRetry={loadData} />
      </div>
    );
  }
  if (loading) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mb-4"></div>
          <p className="text-lg text-gray-600">Lade alle KM-Mannschaften...</p>
        </div>
      </div>
    );
  }

  if (!hasFullAccess) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="text-center py-10">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Zugriff verweigert</h1>
          <Link href="/km-orga" className="text-primary hover:text-primary/80">← Zurück</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-8 max-w-7xl mx-auto">
      <div className="flex items-center gap-4 mb-6">
        <Link href="/km-orga">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-3xl font-bold text-primary">🏆 Alle KM-Mannschaften</h1>
          <p className="text-muted-foreground">Verwaltung aller Teams für die Kreismeisterschaft</p>
        </div>
      </div>

      <Card className="border-2 border-primary bg-primary/5 mb-6">
        <CardContent className="pt-6">
          <div className="space-y-4">
            <div>
              <label className="text-base font-semibold text-gray-800 dark:text-gray-200">🎯 Saison auswählen (Pflichtfeld)</label>
              <select
                value={selectedSaison}
                onChange={(e) => {
                  setSelectedSaison(e.target.value);
                  if (e.target.value) {
                    setLoading(true);
                  }
                }}
                className="w-full mt-2 px-4 py-3 text-lg border-2 border-primary rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                required
              >
                <option value="">🔽 Bitte Saison wählen...</option>
                {sortiereSaisons(saisons).map(saison => {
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

      {saisonFehler && (
        <div className="mb-6"><FehlerKarte titel="Saisons nicht geladen" meldung={saisonFehler} onRetry={loadSaisons} /></div>
      )}
      {!selectedSaison && !saisonFehler && (
        <Card className="mb-6 border-orange-200 bg-orange-50">
          <CardContent className="pt-6">
            <div className="text-center py-4">
              <p className="text-orange-800 font-medium mb-2">⚠️ Bitte wähle zuerst eine Saison aus</p>
              <p className="text-sm text-orange-600">Die Mannschaften werden erst nach der Saisonauswahl angezeigt.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedSaison && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Mannschaften</CardTitle>
                <CardDescription>
                  Alle Mannschaften der gewählten Saison
                </CardDescription>
              </CardHeader>
              <CardContent>
                {mannschaften.length > 0 && (
                  <div className="mb-4 space-y-3">
                    <div>
                      <label htmlFor="filter-verein" className="block text-sm font-medium mb-1">Verein</label>
                      <select
                        id="filter-verein"
                        value={filter.verein}
                        onChange={(e) => setFilter(prev => ({ ...prev, verein: e.target.value }))}
                        className="w-full md:w-80 p-2 border border-gray-300 rounded text-sm"
                      >
                        <option value="">Alle Vereine</option>
                        {[...clubs]
                          .sort((x, y) => String(x.name).localeCompare(String(y.name), 'de'))
                          .map(club => {
                            const hatMannschaften = mannschaften.some(m => m.vereinId === club.id);
                            return (
                              <option
                                key={club.id}
                                value={club.id}
                                className={hatMannschaften ? 'font-bold bg-green-50' : ''}
                              >
                                {hatMannschaften ? '✅ ' : ''}{String(club.name || '').replace(/\s+/g, ' ')}
                              </option>
                            );
                          })}
                      </select>
                    </div>
                    <p className="text-sm text-gray-600">
                      {filter.verein
                        ? `${filteredMannschaften.length} von ${mannschaften.length} Mannschaften`
                        : `${mannschaften.length} Mannschaften`} für {saisons.find(s => s.id === selectedSaison)?.name || 'diese Saison'}
                      {filter.verein && (
                        <button
                          type="button"
                          className="ml-3 text-blue-600 underline"
                          onClick={() => setFilter(prev => ({ ...prev, verein: '' }))}
                        >
                          Filter zurücksetzen
                        </button>
                      )}
                    </p>
                  </div>
                )}

                <div className="space-y-4">
                  {filteredMannschaften.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      {mannschaften.length === 0 
                        ? `Keine Mannschaften für ${saisons.find(s => s.id === selectedSaison)?.name || 'diese Saison'} vorhanden.`
                        : 'Keine Mannschaften für die gewählten Filter gefunden.'
                      }
                    </div>
                  ) : (
                    filteredMannschaften.map(mannschaft => {
                      const verein = clubs.find(c => c.id === mannschaft.vereinId);
                      const disziplin = disziplinen.find(d => d.id === mannschaft.disziplinId);
                      const teamSchuetzen = mannschaft.schuetzenIds.map((id: string) => 
                        schuetzen.find(s => s.id === id)
                      ).filter(Boolean);

                      return (
                        <div
                          key={mannschaft.id}
                          className={`p-4 border rounded-lg transition-colors ${
                            istUeberfuellt(mannschaft.schuetzenIds) ? 'border-red-400 ' : ''
                          }${
                            darfAblegen(mannschaft)
                              ? dropZiel === mannschaft.id
                                ? 'ring-2 ring-blue-500 bg-blue-50'
                                : 'ring-1 ring-blue-300 border-dashed'
                              : ''
                          }`}
                          onDragOver={(e) => {
                            if (!darfAblegen(mannschaft)) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dropZiel !== mannschaft.id) setDropZiel(mannschaft.id);
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dropZiel === mannschaft.id) setDropZiel(null);
                          }}
                          onDrop={(e) => {
                            if (!ziehend || !darfAblegen(mannschaft)) return;
                            e.preventDefault();
                            verschiebeSchuetze(ziehend.schuetzeId, ziehend.vonId, mannschaft.id);
                          }}
                        >
                          {istUeberfuellt(mannschaft.schuetzenIds) && (
                            <div role="alert" className="mb-3 rounded border border-red-300 bg-red-50 p-2 text-sm font-medium text-red-700">
                              ⚠ Diese Mannschaft ist überfüllt: {mannschaft.schuetzenIds.length} statt {MANNSCHAFT_MAX_SCHUETZEN} Schützen. Bitte ziehe einen Schützen in eine andere Mannschaft oder entferne ihn, sonst ist die Mannschaft nicht gültig.
                            </div>
                          )}
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h3 className="font-semibold">
                                {verein?.name} - {disziplin?.name}
                              </h3>
                              <div className="text-sm text-gray-600">
                                {(() => {
                                  const berechnet = calculateWettkampfklassen(teamSchuetzen, mannschaft.disziplinId);
                                  const unique = [...new Set(berechnet.filter(k => k !== 'Unbekannt'))];
                                  const regelCheck = checkMannschaftsregeln(teamSchuetzen, disziplin);
                                  
                                  return (
                                    <>
                                      <div>{unique.length > 0 ? unique.join(', ') : 'Gemischte Klassen'}</div>
                                      {!regelCheck.valid && (
                                        <div className="mt-1 text-red-600 text-xs font-medium">
                                          {regelCheck.message}
                                        </div>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                            </div>
                            <div className="flex gap-2 flex-wrap justify-end">
                              {mannschaft.fixiert && <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 self-center">🔒 Fest</span>}
                              <Button size="sm" variant="outline" title="Fest: wird beim automatischen Bilden nicht verändert oder gelöscht" onClick={() => toggleFest(mannschaft)}>
                                {mannschaft.fixiert ? '🔓 Lösen' : '🔒 Fest'}
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => setEditingTeam(editingTeam === mannschaft.id ? null : mannschaft.id)}>
                                {editingTeam === mannschaft.id ? 'Fertig' : 'Bearbeiten'}
                              </Button>
                              <Button size="sm" variant="destructive" aria-label="Mannschaft löschen" onClick={() => loescheMannschaft(mannschaft, `${verein?.name || 'Mannschaft'} - ${disziplin?.name || ''}`)}>
                                🗑️
                              </Button>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {mannschaft.schuetzenIds.map((sid: string) => {
                              const schuetze: any = schuetzen.find(s => s.id === sid);
                              return (
                              <div
                                key={sid}
                                className={`flex items-center justify-between gap-2 p-2 bg-gray-50 rounded ${schuetze ? 'cursor-grab active:cursor-grabbing' : ''} ${ziehend?.schuetzeId === sid ? 'opacity-50' : ''}`}
                                draggable={!!schuetze && !verschiebt}
                                onDragStart={(e) => startZiehen(e, sid, mannschaft)}
                                onDragEnd={() => { setZiehend(null); setDropZiel(null); }}
                              >
                                <div>
                                  {schuetze ? (
                                    <>
                                      <span>
                                        {schuetze.firstName && schuetze.lastName ? `${schuetze.firstName} ${schuetze.lastName}` : schuetze.name || 'Unbekannt'} ({schuetze.birthYear}, {schuetze.gender === 'male' ? 'm' : schuetze.gender === 'female' ? 'w' : '?'})
                                      </span>
                                      <div className="text-xs text-blue-600">AK: {getAltersklasseForSchuetze(schuetze, disziplin)}</div>
                                      {nichtGemeldet(sid, mannschaft.disziplinId) && (
                                        <div className="text-xs text-orange-700 font-medium">⚠ nicht mehr gemeldet</div>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-red-600 text-sm font-medium">Schütze nicht gefunden (ID {sid})</span>
                                  )}
                                </div>
                                {schuetze && (() => {
                                  const ziele = mannschaften.filter(m =>
                                    m.id !== mannschaft.id && m.vereinId === mannschaft.vereinId && m.disziplinId === mannschaft.disziplinId
                                  );
                                  if (ziele.length === 0) return null;
                                  return (
                                    <select
                                      aria-label="Schütze in andere Mannschaft verschieben"
                                      className="max-w-[9rem] rounded border border-gray-300 bg-white p-1 text-xs"
                                      value=""
                                      disabled={verschiebt}
                                      onChange={(e) => { if (e.target.value) verschiebeSchuetze(sid, mannschaft.id, e.target.value); }}
                                    >
                                      <option value="">Verschieben …</option>
                                      {ziele.map((m, i) => (
                                        <option key={m.id} value={m.id}>{m.name || `Mannschaft ${i + 1}`} ({m.schuetzenIds.length})</option>
                                      ))}
                                    </select>
                                  );
                                })()}
                                {(editingTeam === mannschaft.id || !schuetze || nichtGemeldet(sid, mannschaft.disziplinId)) && (
                                  <Button size="sm" variant="destructive" onClick={() => updateMannschaft(mannschaft.id, mannschaft.schuetzenIds.filter((x: string) => x !== sid))}>
                                    Entfernen
                                  </Button>
                                )}
                              </div>
                              );
                            })}
                          </div>

                          {editingTeam === mannschaft.id && (() => {
                            const voll = mannschaft.schuetzenIds.length >= MANNSCHAFT_MAX_SCHUETZEN;
                            const { passend, andereKlasse } = ermittleKandidaten({
                              mannschaft,
                              mannschaften,
                              schuetzen,
                              meldungen,
                              spoNummer: disziplin?.spoNummer,
                              klasseVon: (s: any) => getAltersklasseForSchuetze(s, disziplin),
                              vereinVon: (s: any) => getShooterClubId(s),
                            });
                            // KM-Orga/Admin: auch andere Klassen möglich, mit Hinweis
                            const anbieten = [...passend, ...andereKlasse];
                            return (
                              <div className="mt-4 p-3 bg-blue-50 rounded">
                                <h4 className="font-medium mb-2">Schütze hinzufügen:</h4>
                                {voll ? (
                                  <p className="text-sm text-gray-700">Die Mannschaft ist mit {MANNSCHAFT_MAX_SCHUETZEN} Schützen voll. Entferne zuerst einen Schützen.</p>
                                ) : (
                                  <div className="space-y-2 max-h-64 overflow-y-auto">
                                    {anbieten.map((s: any) => (
                                      <button key={s.id} className="block w-full text-left p-2 hover:bg-blue-100 rounded text-sm" onClick={() => updateMannschaft(mannschaft.id, [...mannschaft.schuetzenIds, s.id])}>
                                        <span>{s.firstName && s.lastName ? `${s.firstName} ${s.lastName}` : s.name || 'Unbekannt'} ({s.birthYear}, {s.gender === 'male' ? 'm' : 'w'})</span>
                                        <div className="text-xs text-gray-500">
                                          AK: {getAltersklasseForSchuetze(s, disziplin)}
                                          {andereKlasse.some((a: any) => a.id === s.id) && <span className="ml-2 text-orange-600">⚠ andere Klasse als im Team</span>}
                                        </div>
                                      </button>
                                    ))}
                                    {anbieten.length === 0 && (
                                      <div className="text-xs text-gray-600 p-2">Kein weiterer Schütze verfügbar. Es werden nur Schützen dieses Vereins angeboten, die für diese Disziplin gemeldet und in keiner anderen Mannschaft dieser Disziplin sind.</div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>➕ Neue Mannschaft</CardTitle>
                <CardDescription>Leere Mannschaft für einen Verein anlegen, danach mit „Bearbeiten“ Schützen hinzufügen.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <select value={neuVerein} onChange={(e) => setNeuVerein(e.target.value)} className="w-full border rounded px-3 py-2" aria-label="Verein">
                  <option value="">Verein wählen …</option>
                  {[...clubs].sort((x, y) => String(x.name).localeCompare(String(y.name), 'de')).map(c => <option key={c.id} value={c.id}>{String(c.name || '').replace(/\s+/g, ' ')}</option>)}
                </select>
                <select value={neuDisziplin} onChange={(e) => setNeuDisziplin(e.target.value)} className="w-full border rounded px-3 py-2" aria-label="Disziplin">
                  <option value="">Disziplin wählen …</option>
                  {[...disziplinen].sort((x, y) => (parseFloat(x.spoNummer || '0') || 0) - (parseFloat(y.spoNummer || '0') || 0)).map(d => <option key={d.id} value={d.id}>{d.spoNummer ? `${d.spoNummer} - ` : ''}{d.name}</option>)}
                </select>
                <Button onClick={legeMannschaftAn} disabled={!neuVerein || !neuDisziplin || speichert} className="w-full">Mannschaft anlegen</Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>📊 Statistiken</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="text-center p-4 bg-blue-50 rounded-lg">
                    <div className="text-2xl font-bold text-blue-600">{mannschaften.length}</div>
                    <div className="text-sm text-blue-600">Mannschaften gesamt</div>
                  </div>
                  <div className="text-center p-4 bg-green-50 rounded-lg">
                    <div className="text-2xl font-bold text-green-600">
                      {clubs.filter(c => mannschaften.some(m => m.vereinId === c.id)).length}
                    </div>
                    <div className="text-sm text-green-600">Vereine mit Teams</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}