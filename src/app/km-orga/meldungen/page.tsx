"use client";

import { useState, useEffect } from 'react';
import { formatRingen } from '@/lib/km/vm-ergebnis';
import { logError, logInfo, logDebug } from '@/lib/utils/secure-logger';
import { getShooterClubId, ermittleEinzelklasse, type KmAltersklasse } from '@/lib/utils/altersklassen';
import { authFetch } from '@/lib/auth/authFetch';
import { fehlertextAusAntwort } from '@/lib/km/api-fehler';
import { loescheMeldung, loeschenMitMannschaftText } from '@/lib/km/meldung-loeschen';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { istMeldeschlussAbgelaufen, sortiereSaisons } from '@/lib/utils/km-meldeschluss';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { erfolg, fehler as fehlerMeldung, grundAus, anzahlText } from '@/lib/ui/rueckmeldung';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { useKMAuth } from '@/hooks/useKMAuth';
import { KMMeldungenPDFExport } from '@/components/km/km-meldungen-pdf-export';

export default function KMAdminMeldungen() {
  const { toast } = useToast();
  const { hasFullAccess, loading: authLoading } = useKMAuth();
  const [meldungen, setMeldungen] = useState<any[]>([]);
  const [schuetzen, setSchuetzen] = useState<any[]>([]);
  const [disziplinen, setDisziplinen] = useState<any[]>([]);
  const [clubs, setClubs] = useState<any[]>([]);
  const [altersklassenListe, setAltersklassenListe] = useState<KmAltersklasse[]>([]);
  const [loading, setLoading] = useState(true);
  const [offeneAnmerkung, setOffeneAnmerkung] = useState<string | null>(null);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [selectedSaison, setSelectedSaison] = useState('');
  const [saisons, setSaisons] = useState<any[]>([]);
  const [filter, setFilter] = useState({ verein: '', disziplin: '', search: '' });
  const [showMeldungsDialog, setShowMeldungsDialog] = useState(false);
  const [meldungsForm, setMeldungsForm] = useState({
    vereinId: '',
    schuetzeIds: [] as string[],
    disziplinIds: [] as string[],
    vmErgebnis: '',
    lmTeilnahme: false,
    anmerkung: ''
  });
  const [schuetzenSearch, setSchuetzenSearch] = useState('');
  const [vereinSchuetzen, setVereinSchuetzen] = useState<any[]>([]);
  const [editingMeldung, setEditingMeldung] = useState<string | null>(null);
  const [editData, setEditData] = useState<any>({});
  const [loeschFrage, setLoeschFrage] = useState<{ meldungId: string; name: string; teams: Array<{ id: string; name: string }> } | null>(null);
  const [selectedMeldungen, setSelectedMeldungen] = useState<string[]>([]);
  const [showVerschiebenDialog, setShowVerschiebenDialog] = useState(false);
  const [zielSaison, setZielSaison] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    if (hasFullAccess && !authLoading) {
      loadSaisons();
    }
  }, [hasFullAccess, authLoading]);

  useEffect(() => {
    // Lade Daten nur wenn eine Saison ausgewählt ist (Pflichtfeld)
    if (selectedSaison && selectedSaison !== '' && saisons.length > 0) {
      loadData();
    }
  }, [selectedSaison, saisons]);

  const loadSaisons = async () => {
    try {
      const response = await fetch('/api/km/saisons');
      if (response.ok) {
        const data = await response.json();
        const saisonsList = data.data || [];
        
        // Sortiere Saisons: Neueste zuerst (LD 2026 > KKP 2026 > KK 2026)
        const sortedSaisons = saisonsList.sort((a: any, b: any) => {
          // Priorisiere LD (Luftdruck) als neueste Saison
          if (a.name?.includes('Luftdruck') && !b.name?.includes('Luftdruck')) return -1;
          if (!a.name?.includes('Luftdruck') && b.name?.includes('Luftdruck')) return 1;
          
          // Dann nach Jahr sortieren (höher = neuer)
          const yearA = a.jahr || 0;
          const yearB = b.jahr || 0;
          if (yearA !== yearB) return yearB - yearA;
          
          // Dann alphabetisch
          return (a.name || '').localeCompare(b.name || '');
        });
        
        setSaisons(sortedSaisons);
        // Keine automatische Auswahl - Benutzer muss bewusst wählen
      }
    } catch (error) {
      logError('Fehler beim Laden der Saisons:', error);
    }
  };

  const loadData = async () => {
    setLadeFehler(null);
    try {
      const [meldungenRes, disziplinenRes, clubsRes, altersklassenRes] = await Promise.all([
        authFetch(`/api/km/meldungen?saison=${selectedSaison}`),
        fetch('/api/km/disziplinen'),
        fetch('/api/clubs'),
        fetch('/api/km/altersklassen')
      ]);

      const fehlgeschlagen: string[] = [];
      if (!meldungenRes.ok) fehlgeschlagen.push('Meldungen');
      if (!disziplinenRes.ok) fehlgeschlagen.push('Disziplinen');
      if (!clubsRes.ok) fehlgeschlagen.push('Vereine');
      if (!altersklassenRes.ok) fehlgeschlagen.push('Altersklassen');
      if (fehlgeschlagen.length > 0) {
        setLadeFehler(`Nicht geladen: ${fehlgeschlagen.join(', ')}.`);
        return;
      }

      const akData = await altersklassenRes.json();
      setAltersklassenListe(akData.data || []);

      // Lade Schützen direkt aus Firebase (Server, mit Wiederholung)
      const { collection } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase/config');
      const { getDocsRobust } = await import('@/lib/firebase/get-docs-robust');

      // Ohne orderBy('lastName'): sonst fehlen Schützen ohne Nachnamen-Feld komplett
      const shootersSnapshot = await getDocsRobust(collection(db, 'shooters'));
      const allSchuetzen = shootersSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      allSchuetzen.sort((x: any, y: any) => String(x.lastName ?? x.name ?? '').localeCompare(String(y.lastName ?? y.name ?? ''), 'de'));
      setSchuetzen(allSchuetzen);
      setMeldungen((await meldungenRes.json()).data || []);
      setDisziplinen((await disziplinenRes.json()).data || []);
      setClubs((await clubsRes.json()).data || []);
    } catch (error) {
      logError('Fehler beim Laden der Meldungen-Daten:', error);
      setLadeFehler('Daten konnten nicht geladen werden. Bitte Verbindung prüfen.');
    } finally {
      setLoading(false);
    }
  };
  const loadVereinSchuetzen = async (vereinId: string) => {
    if (!vereinId) {
      setVereinSchuetzen([]);
      return;
    }
    
    try {
      // Filtere aus bereits geladenen Schützen
      const vereinsSchuetzen = schuetzen.filter(shooter => {
        return getShooterClubId(shooter) === vereinId;
      });
      setVereinSchuetzen(vereinsSchuetzen);
    } catch (error) {
      logError('Fehler beim Laden der Vereinsschützen:', error);
    }
  };

  const submitMeldung = async () => {
    if (!meldungsForm.vereinId || meldungsForm.schuetzeIds.length === 0 || meldungsForm.disziplinIds.length === 0) {
      toast(fehlerMeldung('Meldung nicht erstellt', 'Es fehlen Angaben.', 'Bitte wähle Verein, Schützen und Disziplinen aus.'));
      return;
    }

    try {
      let meldungenCount = 0;
      let duplicateCount = 0;
      let andereFehlerCount = 0;
      let ersterFehlerGrund = '';
      
      for (const schuetzeId of meldungsForm.schuetzeIds) {
        for (const disziplinId of meldungsForm.disziplinIds) {
          const meldungData = {
            schuetzeId,
            disziplinId,
            saisonId: selectedSaison,
            lmTeilnahme: meldungsForm.lmTeilnahme,
            anmerkung: meldungsForm.anmerkung,
            // Als Text senden: der Server wandelt Komma/Punkt (Zehntel) in eine Zahl und prüft sie
        vmErgebnis: String(meldungsForm.vmErgebnis || '').trim() ? { ringe: String(meldungsForm.vmErgebnis).trim() } : null,
            status: 'gemeldet',
            meldedatum: new Date(),
            gemeldeteVon: 'km-orga'
          };

          const response = await authFetch('/api/km/meldungen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(meldungData)
          });

          if (response.ok) {
            meldungenCount++;
          } else if (response.status === 409) {
            duplicateCount++;
            logInfo('Duplikat erkannt:', { data: response.status });
          } else {
            logInfo('Anderer Fehler:', { data: response.status });
            andereFehlerCount++;
            if (!ersterFehlerGrund) ersterFehlerGrund = await fehlertextAusAntwort(response);
          }
        }
      }

      if (meldungenCount > 0 && duplicateCount === 0 && andereFehlerCount === 0) {
        toast(erfolg('Meldung gespeichert', `${anzahlText(meldungenCount, 'Meldung ist', 'Meldungen sind')} erstellt.`));
        setShowMeldungsDialog(false);
        setMeldungsForm({
          vereinId: '',
          schuetzeIds: [],
          disziplinIds: [],
          vmErgebnis: '',
          lmTeilnahme: false,
          anmerkung: ''
        });
        setVereinSchuetzen([]);
        setSchuetzenSearch('');
        loadData();
      } else if (duplicateCount > 0 || andereFehlerCount > 0) {
        const teile = [
          meldungenCount > 0 ? `${anzahlText(meldungenCount, 'Meldung ist', 'Meldungen sind')} neu erstellt.` : '',
          duplicateCount > 0 ? `${anzahlText(duplicateCount, 'Meldung gab', 'Meldungen gab')} es schon.` : '',
          andereFehlerCount > 0 ? `${anzahlText(andereFehlerCount, 'Meldung konnte', 'Meldungen konnten')} nicht gespeichert werden: ${ersterFehlerGrund}` : '',
        ].filter(Boolean).join(' ');
        toast(fehlerMeldung(meldungenCount > 0 ? 'Nur teilweise gespeichert' : 'Meldung nicht gespeichert', teile));
        
        if (meldungenCount > 0) loadData();
        return;
      } else {
        toast(fehlerMeldung('Meldung nicht gespeichert', 'Es wurde keine Meldung erstellt.', 'Bitte versuche es noch einmal.'));
        return;
      }
    } catch (error) {
      toast(fehlerMeldung('Meldung nicht gespeichert', grundAus(error), 'Bitte prüfe die Verbindung und versuche es noch einmal.'));
    }
  };

  const updateMeldung = async (meldungId: string) => {
    try {
      const response = await authFetch(`/api/km/meldungen/${meldungId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lmTeilnahme: editData.lmTeilnahme,
          vmErgebnis: String(editData.vmRinge ?? '').trim() ? { ringe: String(editData.vmRinge).trim() } : null,
          anmerkung: editData.anmerkung || ''
        })
      });

      if (response.ok) {
        toast(erfolg('Meldung geändert', `Die Meldung von ${schuetzeNameFuerMeldung(meldungId)} ist gespeichert.`));
        setEditingMeldung(null);
        setEditData({});
        loadData();
      } else {
        toast(fehlerMeldung('Meldung nicht geändert', await fehlertextAusAntwort(response), 'Bitte versuche es noch einmal.'));
      }
    } catch (error) {
      toast(fehlerMeldung('Meldung nicht geändert', grundAus(error, 'Keine Verbindung.'), 'Bitte prüfe die Verbindung und versuche es noch einmal.'));
    }
  };

  const schuetzeNameFuerMeldung = (meldungId: string): string => {
    const m = meldungen.find((x: any) => x.id === meldungId);
    const s = m ? schuetzen.find((x: any) => x.id === m.schuetzeId) : null;
    const voll = s ? [s.firstName, s.lastName].filter((x: any) => typeof x === 'string' && x.trim()).join(' ').trim() : '';
    return voll || s?.name || 'Der Schütze';
  };

  const deleteMeldung = async (meldungId: string, bestaetigt = false, ausMannschaftEntfernen = false) => {
    if (!bestaetigt && !confirm('Meldung wirklich löschen?')) return;

    const loeschName = schuetzeNameFuerMeldung(meldungId);
    try {
      const ergebnis = await loescheMeldung(authFetch, meldungId, ausMannschaftEntfernen);

      if (ergebnis.art === 'geloescht') {
        toast(erfolg('Meldung gelöscht', ausMannschaftEntfernen ? `Die Meldung von ${loeschName} ist gelöscht und aus der Mannschaft entfernt.` : `Die Meldung von ${loeschName} ist gelöscht.`));
        loadData();
      } else if (ergebnis.art === 'in-mannschaft') {
        setLoeschFrage({ meldungId, name: schuetzeNameFuerMeldung(meldungId), teams: ergebnis.teams });
      } else {
        toast(fehlerMeldung('Meldung nicht gelöscht', ergebnis.text, 'Bitte versuche es noch einmal.'));
      }
    } catch (error) {
      toast(fehlerMeldung('Meldung nicht gelöscht', grundAus(error, 'Keine Verbindung.'), 'Bitte prüfe die Verbindung und versuche es noch einmal.'));
    }
  };
  const verschiebenMeldungen = async () => {
    if (selectedMeldungen.length === 0 || !zielSaison) {
      toast(fehlerMeldung('Nicht verschoben', 'Es fehlt eine Auswahl.', 'Bitte wähle Meldungen und die Ziel-Saison aus.'));
      return;
    }

    try {
      // Die Route erwartet Saison-IDs und bestimmt Collections, Disziplin-Typ und Altersklasse selbst.
      const response = await authFetch('/api/km/meldungen/verschieben', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meldungIds: selectedMeldungen,
          vonSaison: selectedSaison,
          nachSaison: zielSaison
        })
      });

      if (!response.ok) {
        toast(fehlerMeldung('Meldungen nicht verschoben', await fehlertextAusAntwort(response), 'Bitte versuche es noch einmal.'));
        return;
      }

      const result = await response.json();
      const fehler: { meldungId: string; grund: string }[] = result.fehler || [];
      if (fehler.length === 0) {
        toast(erfolg('Meldungen verschoben', `${anzahlText(result.verschoben, 'Meldung ist', 'Meldungen sind')} in die neue Saison verschoben.`));
        setSelectedMeldungen([]);
        setShowVerschiebenDialog(false);
        setZielSaison('');
      } else {
        const text = fehler.slice(0, 5).map(f => f.grund).join('; ') + (fehler.length > 5 ? ` (+${fehler.length - 5} weitere)` : '');
        toast({ ...fehlerMeldung(`${result.verschoben} verschoben, ${fehler.length} nicht verschoben`, text), duration: 10000 });
        // Nur erfolglose Meldungen bleiben ausgewählt
        const fehlerIds = new Set(fehler.map(f => f.meldungId));
        setSelectedMeldungen(selectedMeldungen.filter(id => fehlerIds.has(id)));
      }
      loadData();
    } catch (error) {
      toast(fehlerMeldung('Meldungen nicht verschoben', grundAus(error, 'Keine Verbindung.'), 'Bitte prüfe die Verbindung und versuche es noch einmal.'));
    }
  };
  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
  };

  // Disziplin nach SpO-Nummer numerisch (1.10, 1.11, 2.10, 11.11, 12.10), dann nach Name
  const vergleicheDisziplin = (a: any, b: any): number => {
    const na = parseFloat(String(a?.spoNummer ?? ''));
    const nb = parseFloat(String(b?.spoNummer ?? ''));
    const aOk = !Number.isNaN(na);
    const bOk = !Number.isNaN(nb);
    if (aOk && bOk && na !== nb) return na - nb;
    if (aOk !== bOk) return aOk ? -1 : 1;
    return String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'de');
  };
  const schuetzeSortKey = (schuetzeId: string) => {
    const s: any = schuetzen.find(x => x.id === schuetzeId);
    return `${s?.lastName ?? s?.name ?? ''} ${s?.firstName ?? ''}`.trim();
  };

  const filteredMeldungen = meldungen.filter(meldung => {
    const schuetze = schuetzen.find(s => s.id === meldung.schuetzeId);
    const disziplin = disziplinen.find(d => d.id === meldung.disziplinId);
    const vereinId = getShooterClubId(schuetze);
    
    if (filter.verein && vereinId !== filter.verein) return false;
    if (filter.disziplin && meldung.disziplinId !== filter.disziplin) return false;
    if (filter.search) {
      const searchLower = filter.search.toLowerCase();
      const schuetzeName = schuetze?.firstName && schuetze?.lastName 
        ? `${schuetze.firstName} ${schuetze.lastName}` 
        : schuetze?.name || '';
      const verein = clubs.find(c => c.id === vereinId);
      
      if (!schuetzeName.toLowerCase().includes(searchLower) &&
          !disziplin?.name?.toLowerCase().includes(searchLower) &&
          !verein?.name?.toLowerCase().includes(searchLower)) {
        return false;
      }
    }
    return true;
  }).sort((a, b) => {
    // Standard (wie in der Übersicht der Sportleiter): Disziplin nach SpO-Nummer, dann Nachname, Vorname
    if (!sortBy || sortBy === 'disziplin') {
      const d = vergleicheDisziplin(
        disziplinen.find(x => x.id === a.disziplinId) || { spoNummer: a.spoNummer },
        disziplinen.find(x => x.id === b.disziplinId) || { spoNummer: b.spoNummer }
      );
      const richtung = sortBy === 'disziplin' && sortOrder === 'desc' ? -1 : 1;
      if (d !== 0) return d * richtung;
      return schuetzeSortKey(a.schuetzeId).localeCompare(schuetzeSortKey(b.schuetzeId), 'de');
    }
    
    const schuetzeA = schuetzen.find(s => s.id === a.schuetzeId);
    const schuetzeB = schuetzen.find(s => s.id === b.schuetzeId);
    const vereinIdA = getShooterClubId(schuetzeA);
    const vereinIdB = getShooterClubId(schuetzeB);
    const vereinA = clubs.find(c => c.id === vereinIdA);
    const vereinB = clubs.find(c => c.id === vereinIdB);
    
    let valueA = '';
    let valueB = '';
    
    switch (sortBy) {
      case 'schuetze':
        valueA = schuetzeA?.firstName && schuetzeA?.lastName ? `${schuetzeA.firstName} ${schuetzeA.lastName}` : schuetzeA?.name || '';
        valueB = schuetzeB?.firstName && schuetzeB?.lastName ? `${schuetzeB.firstName} ${schuetzeB.lastName}` : schuetzeB?.name || '';
        break;
      case 'verein':
        valueA = vereinA?.name || '';
        valueB = vereinB?.name || '';
        break;
      case 'lm':
      {
        // Gültiger Vergleich (gleiche Werte = 0), bei Gleichstand nach Name
        const lm = Number(!!a.lmTeilnahme) - Number(!!b.lmTeilnahme);
        if (lm !== 0) return sortOrder === 'asc' ? lm : -lm;
        return schuetzeSortKey(a.schuetzeId).localeCompare(schuetzeSortKey(b.schuetzeId), 'de');
      }
      default:
        return 0;
    }
    
    const comparison = valueA.localeCompare(valueB);
    return sortOrder === 'asc' ? comparison : -comparison;
  });

  if (loading && selectedSaison) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mb-4"></div>
          <p className="text-lg text-gray-600">Lade alle KM-Meldungen...</p>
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
    <div className="px-2 md:px-4 py-8 max-w-6xl mx-auto">
      <div className="flex flex-col gap-6 mb-6">
        <div className="flex items-center gap-4">
          <Link href="/km-orga">
            <Button variant="outline">← Zurück</Button>
          </Link>
          <div>
            <h1 className="text-xl md:text-3xl font-bold text-primary">📋 KM-Meldungen</h1>
            <p className="text-sm md:text-base text-muted-foreground">Verwaltung aller Meldungen zur Kreismeisterschaft</p>
          </div>
        </div>
        
        <Card className="border-2 border-primary bg-primary/5">
          <CardContent className="pt-6">
            <div className="space-y-4">
              <div>
                <Label className="text-base font-semibold text-gray-800 dark:text-gray-200">🎯 Saison auswählen (Pflichtfeld)</Label>
                <select
                  value={selectedSaison}
                  onChange={(e) => setSelectedSaison(e.target.value)}
                  className="w-full mt-2 px-4 py-3 text-lg border-2 border-primary rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                  required
                >
                  <option value="">🔽 Bitte Saison wählen...</option>
                  {sortiereSaisons(saisons).map(saison => {
                    // KM-Orga darf auch abgelaufene Saisons bearbeiten — daher wählbar,
                    // nur als abgelaufen gekennzeichnet.
                    const abgelaufen = istMeldeschlussAbgelaufen(saison);
                    return (
                      <option key={saison.id} value={saison.id}>
                        {saison.name}{saison.disziplinTyp ? ` (${saison.disziplinTyp})` : ''}{abgelaufen ? ' — abgelaufen' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              
              {selectedSaison && (
                <Button onClick={() => {
                  logDebug('Button clicked, setting dialog to true');
                  setShowMeldungsDialog(true);
                }} className="w-full h-12">
                  <Plus className="h-4 w-4 mr-2" />
                  Meldung für Verein erstellen
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {ladeFehler && selectedSaison && (
        <div className="mb-6">
          <FehlerKarte meldung={ladeFehler} onRetry={loadData} />
        </div>
      )}
      {!selectedSaison && (
        <Card className="mb-6 border-orange-200 bg-orange-50">
          <CardContent className="pt-6">
            <div className="text-center py-4">
              <p className="text-orange-800 font-medium mb-2">⚠️ Bitte wählen Sie zuerst eine Saison aus</p>
              <p className="text-sm text-orange-600">Die Listen werden erst nach der Saisonauswahl angezeigt, um Fehlmeldungen zu vermeiden.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedSaison && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Filter</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 md:grid md:grid-cols-3 md:gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Verein</label>
                  <select
                    value={filter.verein}
                    onChange={(e) => setFilter(prev => ({ ...prev, verein: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded text-sm"
                  >
                    <option value="">Alle Vereine</option>
                    {clubs.map(club => {
                      const hatMeldungen = meldungen.some(m => {
                        const schuetze = schuetzen.find(s => s.id === m.schuetzeId);
                        const vereinId = getShooterClubId(schuetze);
                        return vereinId === club.id;
                      });
                      return (
                        <option 
                          key={club.id} 
                          value={club.id}
                          className={hatMeldungen ? 'font-bold bg-green-50' : ''}
                        >
                          {hatMeldungen ? '✅ ' : ''}{club.name}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Disziplin</label>
                  <select
                    value={filter.disziplin}
                    onChange={(e) => setFilter(prev => ({ ...prev, disziplin: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded text-sm"
                  >
                    <option value="">Alle Disziplinen</option>
                    {disziplinen.map(disziplin => {
                      const hatMeldungen = meldungen.some(m => m.disziplinId === disziplin.id);
                      return (
                        <option 
                          key={disziplin.id} 
                          value={disziplin.id}
                          className={hatMeldungen ? 'font-bold bg-green-50' : ''}
                        >
                          {hatMeldungen ? '✅ ' : ''}{disziplin.spoNummer} - {disziplin.name}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Suche</label>
                  <input
                    type="text"
                    value={filter.search}
                    onChange={(e) => setFilter(prev => ({ ...prev, search: e.target.value }))}
                    placeholder="Name, Disziplin, Verein..."
                    className="w-full p-2 border border-gray-300 rounded text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-col gap-2 md:flex-row md:items-center">
                <Button 
                  variant="outline" 
                  onClick={() => setFilter({ verein: '', disziplin: '', search: '' })}
                  className="w-full h-12 md:w-auto md:h-auto"
                >
                  🔄 Filter zurücksetzen
                </Button>
                
                <KMMeldungenPDFExport
                  meldungen={filteredMeldungen}
                  disziplinen={disziplinen}
                  schuetzen={schuetzen}
                  vereine={clubs}
                  saisonName={saisons.find(s => s.id === selectedSaison)?.name || 'KM'}
                  className="w-full h-12 md:w-auto md:h-auto"
                />
              </div>
              
              {selectedMeldungen.length > 0 && (
                <div className="flex flex-col gap-2 md:flex-row md:items-center">
                  <span className="text-sm font-medium">
                    {selectedMeldungen.length} ausgewählt
                  </span>
                  <Button 
                    onClick={() => setShowVerschiebenDialog(true)}
                    className="w-full h-12 md:w-auto md:h-auto"
                  >
                    🚚 Verschieben nach...
                  </Button>
                  <Button 
                    variant="outline"
                    onClick={() => setSelectedMeldungen([])}
                    className="w-full h-12 md:w-auto md:h-auto"
                  >
                    ✖️ Auswahl aufheben
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {selectedSaison && filteredMeldungen.length > 0 && (() => {
        // Übersicht wie bei den Sportleitern: Anzahl je Disziplin (berücksichtigt die Filter)
        const anzahl = new Map<string, number>();
        for (const m of filteredMeldungen) anzahl.set(m.disziplinId, (anzahl.get(m.disziplinId) || 0) + 1);
        const zeilen = [...anzahl.entries()]
          .map(([id, n]) => ({ id, n, d: disziplinen.find(x => x.id === id) }))
          .sort((x, y) => vergleicheDisziplin(x.d || {}, y.d || {}));
        return (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>
                Meldungen nach Disziplinen
                {filter.verein ? ` – ${clubs.find(c => c.id === filter.verein)?.name || ''}` : ''}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {zeilen.map(z => (
                  <div key={z.id} className="flex justify-between">
                    <span className="text-sm">{z.d ? `${z.d.spoNummer ? `${z.d.spoNummer} - ` : ''}${z.d.name}` : 'Unbekannte Disziplin'}</span>
                    <span className="font-medium">{z.n}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t pt-2 font-medium">
                  <span className="text-sm">Gesamt</span>
                  <span>{filteredMeldungen.length}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {selectedSaison && (
        <Card>
          <CardHeader>
            <CardTitle>Meldungen ({filteredMeldungen.length})</CardTitle>
          </CardHeader>
          <CardContent>
          {/* Mobile Card Layout */}
          <div className="block md:hidden space-y-4">
            {filteredMeldungen.map(meldung => {
              const schuetze = schuetzen.find(s => s.id === meldung.schuetzeId);
              const disziplin = disziplinen.find(d => d.id === meldung.disziplinId);
              const vereinId = getShooterClubId(schuetze);
              const verein = clubs.find(c => c.id === vereinId);

              return (
                <Card key={meldung.id} className="p-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium">
                        {schuetze?.firstName && schuetze?.lastName 
                          ? `${schuetze.firstName} ${schuetze.lastName}`
                          : schuetze?.name || 'Unbekannt'
                        }
                      </h3>
                      <span className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded">
                        {(() => {
                          const currentSaison = saisons.find(s => s.id === selectedSaison);
                          return ermittleEinzelklasse({
                            birthYear: schuetze?.birthYear,
                            gender: schuetze?.gender,
                            auflage: !!disziplin?.auflage,
                            spoNummer: disziplin?.spoNummer,
                            saisonJahr: currentSaison?.jahr || new Date().getFullYear(),
                            altersklassen: altersklassenListe,
                            altersgenehmigung: !!schuetze?.sondergenehmigung
                          }) || 'Unbekannt';
                        })()
                        }
                      </span>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div><span className="font-medium">Verein:</span> {verein?.name || 'Unbekannt'}</div>
                        <div>
                          <span className="font-medium">Disziplin:</span> 
                          {editingMeldung === meldung.id ? (
                            <select
                              value={editData.disziplinId || meldung.disziplinId}
                              disabled
                              title="Die Disziplin lässt sich nicht ändern. Bitte die Meldung löschen und neu melden."
                              onChange={(e) => setEditData((prev: any) => ({...prev, disziplinId: e.target.value}))}
                              className="w-full p-1 border rounded text-sm mt-1 opacity-60"
                            >
                              {disziplinen.map(d => (
                                <option key={d.id} value={d.id}>
                                  {d.spoNummer} - {d.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <>
                              {disziplin?.spoNummer}
                              <div className="text-xs text-gray-500">{disziplin?.name}</div>
                            </>
                          )}
                        </div>
                      <div className="flex items-center gap-4">
                        <div>
                          <span className="font-medium">LM:</span>
                          {editingMeldung === meldung.id ? (
                            <input
                              type="checkbox"
                              checked={editData.lmTeilnahme || false}
                              onChange={(e) => setEditData((prev: any) => ({...prev, lmTeilnahme: e.target.checked}))}
                              className="w-4 h-4 ml-2"
                            />
                          ) : (
                            <span className={`ml-2 px-2 py-1 rounded text-xs ${
                              meldung.lmTeilnahme 
                                ? 'bg-green-100 text-green-700' 
                                : 'bg-gray-100 text-gray-700'
                            }`}>
                              {meldung.lmTeilnahme ? 'Ja' : 'Nein'}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="font-medium">VM:</span>
                          {editingMeldung === meldung.id ? (
                            <input
                              type="text"
                              inputMode="decimal"
                              value={editData.vmRinge || ''}
                              onChange={(e) => setEditData((prev: any) => ({...prev, vmRinge: e.target.value}))}
                              className="w-20 p-1 border rounded text-sm ml-2"
                              placeholder="z. B. 387,5"
                            />
                          ) : (
                            meldung.vmErgebnis?.ringe ? (
                              <span className="text-green-600 font-medium ml-2">
                                {formatRingen(meldung.vmErgebnis.ringe)}
                              </span>
                            ) : (
                              <span className="text-gray-400 ml-2">-</span>
                            )
                          )}
                        </div>
                      </div>
                      <div className="text-xs text-gray-500">
                        Datum: {(() => {
                          if (meldung.meldedatum?._seconds) {
                            return new Date(meldung.meldedatum._seconds * 1000).toLocaleDateString('de-DE');
                          } else if (meldung.meldedatum?.seconds) {
                            return new Date(meldung.meldedatum.seconds * 1000).toLocaleDateString('de-DE');
                          } else if (meldung.createdAt?._seconds) {
                            return new Date(meldung.createdAt._seconds * 1000).toLocaleDateString('de-DE');
                          } else if (meldung.createdAt?.seconds) {
                            return new Date(meldung.createdAt.seconds * 1000).toLocaleDateString('de-DE');
                          }
                          return new Date().toLocaleDateString('de-DE');
                        })()}
                      </div>
                    </div>
                    {meldung.anmerkung && (
                      <div className="text-xs text-blue-600 bg-blue-50 p-2 rounded border">
                        <strong>Anmerkung:</strong> {meldung.anmerkung}
                      </div>
                    )}
                    <div className="flex flex-col gap-2 pt-2">
                      {editingMeldung === meldung.id ? (
                        <>
                          <button 
                            onClick={() => updateMeldung(meldung.id)}
                            className="w-full text-green-600 hover:text-green-800 text-sm px-3 py-3 border border-green-300 rounded font-medium"
                          >
                            ✓ Speichern
                          </button>
                          <button 
                            onClick={() => {
                              setEditingMeldung(null);
                              setEditData({});
                            }}
                            className="w-full text-gray-600 hover:text-gray-800 text-sm px-3 py-3 border border-gray-300 rounded font-medium"
                          >
                            ✕ Abbrechen
                          </button>
                        </>
                      ) : (
                        <>
                          <button 
                            onClick={() => {
                              setEditingMeldung(meldung.id);
                              setEditData({
                                lmTeilnahme: meldung.lmTeilnahme,
                                vmRinge: formatRingen(meldung.vmErgebnis?.ringe),
                                anmerkung: meldung.anmerkung || '',
                                disziplinId: meldung.disziplinId
                              });
                            }}
                            className="w-full text-blue-600 hover:text-blue-800 text-sm px-3 py-3 border border-blue-300 rounded font-medium"
                          >
                            ✏️ Bearbeiten
                          </button>
                          <button 
                            onClick={() => deleteMeldung(meldung.id)}
                            className="w-full text-red-600 hover:text-red-800 text-sm px-3 py-3 border border-red-300 rounded font-medium"
                          >
                            🗑️ Löschen
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
            {filteredMeldungen.length === 0 && (
              <div className="text-center py-10 text-gray-500">
                {(filter.verein || filter.disziplin || filter.search) ? (
                  <>
                    <p className="font-medium mb-1">Keine Meldungen für den aktuellen Filter</p>
                    <p className="text-sm">Filter zurücksetzen, um alle Meldungen dieser Saison zu sehen.</p>
                  </>
                ) : (
                  <>
                    <p className="font-medium mb-1">Noch keine Meldungen in dieser Saison</p>
                    <p className="text-sm">Oben über „Meldung für Verein erstellen" Schützen zu Disziplinen anmelden.</p>
                  </>
                )}
              </div>
            )}
          </div>
          
          {/* Desktop Table Layout */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="p-2 text-left">
                    <Checkbox 
                      checked={selectedMeldungen.length === filteredMeldungen.length && filteredMeldungen.length > 0}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedMeldungen(filteredMeldungen.map(m => m.id));
                        } else {
                          setSelectedMeldungen([]);
                        }
                      }}
                    />
                  </th>
                  <th className="p-2 text-left cursor-pointer hover:bg-gray-100" onClick={() => handleSort('schuetze')}>Schütze {sortBy === 'schuetze' && (sortOrder === 'asc' ? '↑' : '↓')}</th>
                  <th className="p-2 text-left cursor-pointer hover:bg-gray-100" onClick={() => handleSort('verein')}>Verein {sortBy === 'verein' && (sortOrder === 'asc' ? '↑' : '↓')}</th>
                  <th className="p-2 text-left cursor-pointer hover:bg-gray-100" onClick={() => handleSort('disziplin')}>Disziplin {sortBy === 'disziplin' && (sortOrder === 'asc' ? '↑' : '↓')}</th>
                  <th className="p-2 text-left cursor-pointer hover:bg-gray-100" onClick={() => handleSort('klasse')}>Klasse {sortBy === 'klasse' && (sortOrder === 'asc' ? '↑' : '↓')}</th>
                  <th className="p-2 text-left cursor-pointer hover:bg-gray-100" onClick={() => handleSort('lm')}>LM {sortBy === 'lm' && (sortOrder === 'asc' ? '↑' : '↓')}</th>
                  <th className="p-2 text-left">VM</th>
                  <th className="p-2 text-left">Datum</th>
                  <th className="p-2 text-left">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {filteredMeldungen.map(meldung => {
                  const schuetze = schuetzen.find(s => s.id === meldung.schuetzeId);
                  const disziplin = disziplinen.find(d => d.id === meldung.disziplinId);
                  const vereinId = getShooterClubId(schuetze);
                  const verein = clubs.find(c => c.id === vereinId);

                  return (
                    <tr key={meldung.id} className="border-b hover:bg-gray-50">
                      <td className="p-2">
                        <Checkbox 
                          checked={selectedMeldungen.includes(meldung.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedMeldungen(prev => [...prev, meldung.id]);
                            } else {
                              setSelectedMeldungen(prev => prev.filter(id => id !== meldung.id));
                            }
                          }}
                        />
                      </td>
                      <td className="p-2 font-medium">
                        <div className="flex items-center gap-2">
                          {schuetze?.firstName && schuetze?.lastName 
                            ? `${schuetze.firstName} ${schuetze.lastName}`
                            : schuetze?.name || 'Unbekannt'
                          }
                          {meldung.anmerkung && (
                            <div className="relative group">
                              {/* Antippen zeigt die Anmerkung (Touch-Geräte kennen kein Hover) */}
                              <button
                                type="button"
                                aria-label="Anmerkung anzeigen"
                                aria-expanded={offeneAnmerkung === meldung.id}
                                onClick={() => setOffeneAnmerkung(v => (v === meldung.id ? null : meldung.id))}
                                className="text-blue-500 cursor-help text-sm px-1"
                              >ℹ️</button>
                              <div className={`absolute bottom-full right-0 mb-2 px-2 py-1 bg-black text-white text-xs rounded transition-opacity z-10 w-max max-w-[16rem] whitespace-normal ${offeneAnmerkung === meldung.id ? 'opacity-100' : 'opacity-0 pointer-events-none group-hover:opacity-100'}`}>
                                {meldung.anmerkung}
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-2">{verein?.name || 'Unbekannt'}</td>
                      <td className="p-2">
                        {editingMeldung === meldung.id ? (
                          <select
                            value={editData.disziplinId || meldung.disziplinId}
                            disabled
                            title="Die Disziplin lässt sich nicht ändern. Bitte die Meldung löschen und neu melden."
                            onChange={(e) => setEditData((prev: any) => ({...prev, disziplinId: e.target.value}))}
                            className="w-full p-1 border rounded text-sm opacity-60"
                          >
                            {disziplinen.map(d => (
                              <option key={d.id} value={d.id}>
                                {d.spoNummer} - {d.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div>
                            <span className="font-medium">{disziplin?.spoNummer}</span>
                            <div className="text-xs text-gray-500">{disziplin?.name}</div>
                          </div>
                        )}
                      </td>
                      <td className="p-2">
                        <span className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded">
                          {(() => {
                            const currentSaison = saisons.find(s => s.id === selectedSaison);
                            return ermittleEinzelklasse({
                              birthYear: schuetze?.birthYear,
                              gender: schuetze?.gender,
                              auflage: !!disziplin?.auflage,
                              spoNummer: disziplin?.spoNummer,
                              saisonJahr: currentSaison?.jahr || new Date().getFullYear(),
                              altersklassen: altersklassenListe,
                              altersgenehmigung: !!schuetze?.sondergenehmigung
                            }) || 'Unbekannt';
                          })()
                          }
                        </span>
                      </td>
                      <td className="p-2">
                        {editingMeldung === meldung.id ? (
                          <input
                            type="checkbox"
                            checked={editData.lmTeilnahme || false}
                            onChange={(e) => setEditData((prev: any) => ({...prev, lmTeilnahme: e.target.checked}))}
                            className="w-4 h-4"
                          />
                        ) : (
                          <span className={`px-2 py-1 rounded text-xs ${
                            meldung.lmTeilnahme 
                              ? 'bg-green-100 text-green-700' 
                              : 'bg-gray-100 text-gray-700'
                          }`}>
                            {meldung.lmTeilnahme ? 'Ja' : 'Nein'}
                          </span>
                        )}
                      </td>
                      <td className="p-2">
                        {editingMeldung === meldung.id ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editData.vmRinge || ''}
                            onChange={(e) => setEditData((prev: any) => ({...prev, vmRinge: e.target.value}))}
                            className="w-20 p-1 border rounded text-sm"
                            placeholder="z. B. 387,5"
                          />
                        ) : (
                          meldung.vmErgebnis?.ringe ? (
                            <span className="text-green-600 font-medium">
                              {formatRingen(meldung.vmErgebnis.ringe)}
                            </span>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )
                        )}
                      </td>
                      <td className="p-2 text-xs text-gray-500">
                        {(() => {
                          if (meldung.meldedatum?._seconds) {
                            return new Date(meldung.meldedatum._seconds * 1000).toLocaleDateString('de-DE');
                          } else if (meldung.meldedatum?.seconds) {
                            return new Date(meldung.meldedatum.seconds * 1000).toLocaleDateString('de-DE');
                          } else if (meldung.createdAt?._seconds) {
                            return new Date(meldung.createdAt._seconds * 1000).toLocaleDateString('de-DE');
                          } else if (meldung.createdAt?.seconds) {
                            return new Date(meldung.createdAt.seconds * 1000).toLocaleDateString('de-DE');
                          }
                          return new Date().toLocaleDateString('de-DE');
                        })()}
                      </td>
                      <td className="p-2">
                        <div className="flex gap-1">
                          {editingMeldung === meldung.id ? (
                            <>
                              <button 
                                onClick={() => updateMeldung(meldung.id)}
                                className="text-green-600 hover:text-green-800 text-xs px-2 py-1 border border-green-300 rounded"
                              >
                                ✓
                              </button>
                              <button 
                                onClick={() => {
                                  setEditingMeldung(null);
                                  setEditData({});
                                }}
                                className="text-gray-600 hover:text-gray-800 text-xs px-2 py-1 border border-gray-300 rounded"
                              >
                                ✕
                              </button>
                            </>
                          ) : (
                            <>
                              <button 
                                onClick={() => {
                                  setEditingMeldung(meldung.id);
                                  setEditData({
                                    lmTeilnahme: meldung.lmTeilnahme,
                                    vmRinge: formatRingen(meldung.vmErgebnis?.ringe),
                                    anmerkung: meldung.anmerkung || '',
                                    disziplinId: meldung.disziplinId
                                  });
                                }}
                                className="text-blue-600 hover:text-blue-800 text-xs px-2 py-1 border border-blue-300 rounded"
                              >
                                ✏️
                              </button>
                              <button 
                                onClick={() => deleteMeldung(meldung.id)}
                                className="text-red-600 hover:text-red-800 text-xs px-2 py-1 border border-red-300 rounded"
                              >
                                🗑️
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            
            {filteredMeldungen.length === 0 && (
              <div className="text-center py-10 text-gray-500">
                {(filter.verein || filter.disziplin || filter.search) ? (
                  <>
                    <p className="font-medium mb-1">Keine Meldungen für den aktuellen Filter</p>
                    <p className="text-sm">Filter zurücksetzen, um alle Meldungen dieser Saison zu sehen.</p>
                  </>
                ) : (
                  <>
                    <p className="font-medium mb-1">Noch keine Meldungen in dieser Saison</p>
                    <p className="text-sm">Oben über „Meldung für Verein erstellen" Schützen zu Disziplinen anmelden.</p>
                  </>
                )}
              </div>
            )}
          </div>
        </CardContent>
        </Card>
      )}

      {/* Meldungs-Dialog */}
      <Dialog open={showMeldungsDialog} onOpenChange={(open) => {
        logDebug('Dialog onOpenChange:', open);
        setShowMeldungsDialog(open);
      }}>
        <DialogContent className="max-w-2xl mx-auto">
          <DialogHeader>
            <DialogTitle>📋 Neue Meldung für Verein erstellen</DialogTitle>
            <DialogDescription>
              Erstellen Sie eine neue KM-Meldung für einen Schützen aus einem Verein.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Verein auswählen *</Label>
              <NativeSelect
                value={meldungsForm.vereinId} 
                onValueChange={(value) => {
                  setMeldungsForm(prev => ({ ...prev, vereinId: value, schuetzeIds: [] }));
                  loadVereinSchuetzen(value);
                  setSchuetzenSearch('');
                }}
                placeholder="Verein wählen..."
                options={clubs.map(club => ({ value: club.id, label: club.name }))}
              />
            </div>

            {meldungsForm.vereinId && (
              <div>
                <Label>Schützen auswählen * ({meldungsForm.schuetzeIds.length} ausgewählt)</Label>
                <Input 
                  placeholder="Schützen suchen..."
                  value={schuetzenSearch}
                  onChange={(e) => setSchuetzenSearch(e.target.value)}
                  className="mb-2"
                />
                <div className="grid grid-cols-1 gap-2 max-h-40 overflow-y-auto border rounded p-2">
                  {vereinSchuetzen
                    .filter(schuetze => {
                      const name = schuetze.firstName && schuetze.lastName 
                        ? `${schuetze.firstName} ${schuetze.lastName}` 
                        : schuetze.name || '';
                      return name.toLowerCase().includes(schuetzenSearch.toLowerCase());
                    })
                    .map(schuetze => (
                    <div key={schuetze.id} className="flex items-center space-x-2">
                      <Checkbox 
                        id={`schuetze-${schuetze.id}`}
                        checked={meldungsForm.schuetzeIds.includes(schuetze.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setMeldungsForm(prev => ({
                              ...prev,
                              schuetzeIds: [...prev.schuetzeIds, schuetze.id]
                            }));
                          } else {
                            setMeldungsForm(prev => ({
                              ...prev,
                              schuetzeIds: prev.schuetzeIds.filter(id => id !== schuetze.id)
                            }));
                          }
                        }}
                      />
                      <Label htmlFor={`schuetze-${schuetze.id}`} className="text-sm flex items-center gap-2 flex-wrap">
                        <span>
                          {schuetze.firstName && schuetze.lastName
                            ? `${schuetze.firstName} ${schuetze.lastName}`
                            : schuetze.name}
                        </span>
                        {(() => {
                          // Wettkampfklassen-Vorschau: hilft der KM-Orga schon beim
                          // Anmelden zu sehen, in welche Altersklasse der Schütze fällt.
                          // Referenz-Disziplin = erste ausgewählte (Auflage/SPO-abhängig).
                          const currentSaison = saisons.find(s => s.id === selectedSaison);
                          const refDisziplin = disziplinen.find(d => meldungsForm.disziplinIds.includes(d.id));
                          const klasse = ermittleEinzelklasse({
                            birthYear: schuetze?.birthYear,
                            gender: schuetze?.gender,
                            auflage: !!refDisziplin?.auflage,
                            spoNummer: refDisziplin?.spoNummer,
                            saisonJahr: currentSaison?.jahr || new Date().getFullYear(),
                            altersklassen: altersklassenListe,
                            altersgenehmigung: !!schuetze?.sondergenehmigung
                          });
                          if (!klasse) return null;
                          return (
                            <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded">
                              {klasse}
                            </span>
                          );
                        })()}
                        {(() => {
                          // Vorwarnung: Ist der Schütze in ALLEN gerade gewählten
                          // Disziplinen schon gemeldet, würde die Meldung als Duplikat
                          // abgelehnt (Server: 409). Das zeigen wir vorab an.
                          if (meldungsForm.disziplinIds.length === 0) return null;
                          const alleSchonGemeldet = meldungsForm.disziplinIds.every(dId =>
                            meldungen.some(m => m.schuetzeId === schuetze.id && m.disziplinId === dId)
                          );
                          if (!alleSchonGemeldet) return null;
                          return (
                            <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-800 rounded">
                              bereits gemeldet
                            </span>
                          );
                        })()}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <Label>Disziplinen auswählen *</Label>
              <div className="grid grid-cols-2 gap-2 mt-2 max-h-40 overflow-y-auto border rounded p-2">
                {disziplinen.map(disziplin => (
                  <div key={disziplin.id} className="flex items-center space-x-2">
                    <Checkbox 
                      id={disziplin.id}
                      checked={meldungsForm.disziplinIds.includes(disziplin.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setMeldungsForm(prev => ({
                            ...prev,
                            disziplinIds: [...prev.disziplinIds, disziplin.id]
                          }));
                        } else {
                          setMeldungsForm(prev => ({
                            ...prev,
                            disziplinIds: prev.disziplinIds.filter(id => id !== disziplin.id)
                          }));
                        }
                      }}
                    />
                    <Label htmlFor={disziplin.id} className="text-sm">
                      {disziplin.spoNummer} - {disziplin.name}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>VM-Ergebnis (Ringe)</Label>
                <Input 
                  type="text"
                  inputMode="decimal"
                  placeholder="z. B. 387,5"
                  value={meldungsForm.vmErgebnis}
                  onChange={(e) => setMeldungsForm(prev => ({ ...prev, vmErgebnis: e.target.value }))}
                />
              </div>
              <div className="flex items-center space-x-2 mt-6">
                <Checkbox 
                  id="lmTeilnahme"
                  checked={meldungsForm.lmTeilnahme}
                  onCheckedChange={(checked) => setMeldungsForm(prev => ({ ...prev, lmTeilnahme: !!checked }))}
                />
                <Label htmlFor="lmTeilnahme">LM-Teilnahme</Label>
              </div>
            </div>

            <div>
              <Label>Anmerkungen</Label>
              <Input 
                placeholder="z.B. 'Max Mustermann und Peter Schmidt teilen sich ein Gewehr' oder 'Verein hat nur 2 Luftgewehre'"
                value={meldungsForm.anmerkung}
                onChange={(e) => setMeldungsForm(prev => ({ ...prev, anmerkung: e.target.value }))}
              />
              <div className="text-xs text-gray-500 mt-1">
                💡 Gewehr-Sharing: Bitte beide Namen nennen oder Vereins-Geräteanzahl angeben
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-4 md:flex-row md:justify-end">
              <Button variant="outline" onClick={() => setShowMeldungsDialog(false)} className="w-full h-12 md:w-auto md:h-auto">
                ✕ Abbrechen
              </Button>
              <Button onClick={submitMeldung} className="w-full h-12 md:w-auto md:h-auto">
                ✓ Meldung erstellen
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Verschieben-Dialog */}
      <Dialog open={showVerschiebenDialog} onOpenChange={setShowVerschiebenDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>🚚 Meldungen verschieben</DialogTitle>
            <DialogDescription>
              {selectedMeldungen.length} Meldungen in eine andere Saison verschieben.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Ziel-Saison auswählen *</Label>
              <select
                value={zielSaison}
                onChange={(e) => setZielSaison(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded mt-1"
              >
                <option value="">Saison wählen...</option>
                {sortiereSaisons(saisons)
                  .filter(s => s.id !== selectedSaison)
                  .map(saison => (
                    <option key={saison.id} value={saison.id}>
                      {saison.name} ({saison.disziplinTyp || 'Alle Disziplinen'})
                    </option>
                  ))
                }
              </select>
            </div>
            
            <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
              <p className="text-sm text-yellow-800">
                ⚠️ <strong>Achtung:</strong> Die Meldungen werden aus der aktuellen Saison entfernt und in die Ziel-Saison kopiert. Diese Aktion kann nicht rückgängig gemacht werden.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-4 md:flex-row md:justify-end">
              <Button 
                variant="outline" 
                onClick={() => {
                  setShowVerschiebenDialog(false);
                  setZielSaison('');
                }}
                className="w-full h-12 md:w-auto md:h-auto"
              >
                ✖️ Abbrechen
              </Button>
              <Button 
                onClick={verschiebenMeldungen}
                disabled={!zielSaison}
                className="w-full h-12 md:w-auto md:h-auto"
              >
                🚚 {selectedMeldungen.length} Meldungen verschieben
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!loeschFrage} onOpenChange={(offen) => { if (!offen) setLoeschFrage(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Meldung löschen?</DialogTitle>
            <DialogDescription>
              {loeschFrage ? loeschenMitMannschaftText(loeschFrage.name, loeschFrage.teams) : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 pt-4 md:flex-row md:justify-end">
            <Button variant="outline" onClick={() => setLoeschFrage(null)}>Abbrechen</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (loeschFrage) {
                  const f = loeschFrage;
                  setLoeschFrage(null);
                  deleteMeldung(f.meldungId, true, true);
                }
              }}
            >
              Löschen und entfernen
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
