"use client";

import { useState, useEffect, useMemo, useRef, type DragEvent } from 'react';
import { istMeldeschlussAbgelaufen, sortiereSaisons } from '@/lib/utils/km-meldeschluss';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { erfolg, fehler as fehlerMeldung, grundAus, anzahlText } from '@/lib/ui/rueckmeldung';
import Link from 'next/link';
import { useKMAuth } from '@/hooks/useKMAuth';
import { BackButton } from '@/components/ui/back-button';
import { KMProvider, useKMContext } from '@/contexts/KMContext';
import { KMClubSwitcher } from '@/components/ui/km-club-switcher';
import { getShooterClubId, ermittleEinzelklasse, type KmAltersklasse } from '@/lib/utils/altersklassen';
import { ermittleKandidaten, MANNSCHAFT_MAX_SCHUETZEN } from '@/lib/km/mannschaft-bearbeiten';
import { istUeberfuellt } from '@/lib/km/mannschaft-verschieben';
import { ermittleRegelGruppe } from '@/lib/km/mannschaftsregeln';
import { grundFuerRegel, grundGruppeZuKlein, schuetzeName, type Plan } from '@/lib/km/mannschaft-plan';
import { formatRingen } from '@/lib/km/vm-ergebnis';
import { authFetch } from '@/lib/auth/authFetch';
import { FehlerKarte } from '@/components/ui/fehler-karte';

interface Mannschaft {
  id: string;
  vereinId: string;
  clubId?: string;
  disziplinId: string;
  wettkampfklassen: string[];
  schuetzenIds: string[];
  name?: string;
  saison: string;
  fixiert?: boolean;
}

interface Shooter {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  birthYear: number;
  gender: 'male' | 'female';
}

const FEST_HINWEIS =
  "Diese Mannschaft ist jetzt fest und wird beim automatischen Bilden nicht überschrieben. Mit 'Lösen' gibst du sie wieder frei.";

/** Lädt eine Liste aus einer API-Antwort { success, data }. Wirft bei Fehler (nie still eine leere Liste). */
async function ladeListe(url: string, mitAnmeldung: boolean): Promise<any[]> {
  const res = await (mitAnmeldung ? authFetch(url) : fetch(url));
  if (!res.ok) throw new Error(`Status ${res.status}`);
  const json = await res.json();
  if (json && json.success === false) throw new Error(json.error || 'Fehler');
  return Array.isArray(json?.data) ? json.data : [];
}

function KMMannschaftenContent() {
  const { toast } = useToast();
  const { hasKMAccess, userRole, loading: authLoading } = useKMAuth();
  const { currentClubId, userClubIds } = useKMContext();
  const istOrga = userRole === 'admin' || userRole === 'km_organisator';

  const [mannschaften, setMannschaften] = useState<Mannschaft[]>([]);
  const [schuetzen, setSchuetzen] = useState<Shooter[]>([]);
  const [disziplinen, setDisziplinen] = useState<any[]>([]);
  const [clubs, setClubs] = useState<any[]>([]);
  const [meldungen, setMeldungen] = useState<any[]>([]);
  const [altersklassen, setAltersklassen] = useState<KmAltersklasse[]>([]);
  const [saisons, setSaisons] = useState<any[]>([]);
  const [selectedSaison, setSelectedSaison] = useState<string>('');
  const [selectedDisziplin, setSelectedDisziplin] = useState('');

  const [saisonsLaden, setSaisonsLaden] = useState(true);
  const [saisonFehler, setSaisonFehler] = useState<string | null>(null);
  // Daten der gewählten Saison: erst "bereit", wenn ALLE Anfragen durch sind. Fehler werden gesammelt.
  const [datenBereit, setDatenBereit] = useState(false);
  const [ladeFehler, setLadeFehler] = useState<string[]>([]);

  const [editingTeam, setEditingTeam] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [vorschau, setVorschau] = useState<Plan | null>(null);
  const [vorschauOffen, setVorschauOffen] = useState(false);
  const festHinweisGezeigt = useRef(false);
  const ladeNummer = useRef(0);

  const saisonObj = saisons.find(s => s.id === selectedSaison);
  // Saisonjahr der gewählten Saison (Alter = Saisonjahr - Geburtsjahr)
  const sportjahr = Number(saisonObj?.jahr) || 0;
  const meldeschlussVorbei = !istOrga && !!saisonObj && istMeldeschlussAbgelaufen(saisonObj);
  const datenFehlen = ladeFehler.length > 0;
  // Bilden/Anlegen/Bearbeiten sind gesperrt, solange Daten fehlen oder (für Sportleiter) der Meldeschluss vorbei ist.
  const gesperrt = !datenBereit || datenFehlen || meldeschlussVorbei;
  const zielVerein = currentClubId || (userClubIds.length === 1 ? userClubIds[0] : undefined);

  // Altersklasse: bei der Meldung gespeichert, sonst datengetrieben aus km_altersklassen.
  const klasseFuer = (schuetze: any, disziplin: any): string => {
    const meldung = meldungen.find(m => m.schuetzeId === schuetze?.id && m.disziplinId === disziplin?.id);
    if (meldung?.altersklasse) return meldung.altersklasse as string;
    if (!sportjahr || !disziplin) return 'Unbekannt';
    return (
      ermittleEinzelklasse({
        birthYear: schuetze?.birthYear,
        gender: schuetze?.gender,
        auflage: !!disziplin.auflage,
        spoNummer: disziplin.spoNummer,
        saisonJahr: sportjahr,
        altersklassen,
        altersgenehmigung: !!schuetze?.sondergenehmigung
      }) || 'Unbekannt'
    );
  };

  const vereinSichtbar = (vereinId: string): boolean => {
    if (userClubIds.length === 0) return !currentClubId || vereinId === currentClubId;
    return userClubIds.includes(vereinId) && (!currentClubId || vereinId === currentClubId);
  };

  const loadSaisons = async () => {
    setSaisonsLaden(true);
    setSaisonFehler(null);
    try {
      // Sportleiter sehen nur aktive Saisons, die KM-Orga alle.
      const liste = await ladeListe(istOrga ? '/api/km/saisons' : '/api/km/saisons?status=aktiv', false);
      const sichtbar = istOrga ? liste : liste.filter(s => String(s.status || '').toLowerCase() === 'aktiv');
      setSaisons(sortiereSaisons(sichtbar));
    } catch (e) {
      logError('Saisons API failed:', e);
      setSaisons([]);
      setSaisonFehler('Die Saisons konnten nicht geladen werden.');
    } finally {
      setSaisonsLaden(false);
    }
  };

  const loadData = async () => {
    if (!selectedSaison) return;
    const nummer = ++ladeNummer.current;
    setDatenBereit(false);
    setLadeFehler([]);
    const saison = encodeURIComponent(selectedSaison);
    const aufgaben: Array<{ label: string; lauf: Promise<any[]> }> = [
      { label: 'Mannschaften', lauf: ladeListe(`/api/km/mannschaften?saison=${saison}`, false) },
      { label: 'Schützen', lauf: ladeListe('/api/shooters', true) },
      { label: 'Meldungen', lauf: ladeListe(`/api/km/meldungen?saison=${saison}`, true) },
      { label: 'Disziplinen', lauf: ladeListe(`/api/km/disziplinen?saisonId=${saison}`, false) },
      { label: 'Vereine', lauf: ladeListe('/api/clubs', false) },
      { label: 'Altersklassen', lauf: ladeListe('/api/km/altersklassen', false) },
    ];
    const ergebnisse = await Promise.allSettled(aufgaben.map(a => a.lauf));
    if (nummer !== ladeNummer.current) return; // neuere Anfrage läuft
    const fehlend: string[] = [];
    const wert = (i: number): any[] => {
      const r = ergebnisse[i];
      if (r.status === 'fulfilled') return r.value;
      logError(`${aufgaben[i].label} konnten nicht geladen werden:`, r.reason);
      fehlend.push(aufgaben[i].label);
      return [];
    };
    setMannschaften(wert(0));
    setSchuetzen(wert(1));
    setMeldungen(wert(2));
    setDisziplinen(wert(3));
    setClubs(wert(4));
    setAltersklassen(wert(5));
    setLadeFehler(fehlend);
    setDatenBereit(true);
  };

  useEffect(() => {
    if (hasKMAccess && !authLoading) loadSaisons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasKMAccess, authLoading, istOrga]);

  useEffect(() => {
    setEditingTeam(null);
    if (selectedSaison) {
      loadData();
    } else {
      ladeNummer.current++;
      setDatenBereit(false);
      setLadeFehler([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSaison]);

  const sichtbareMannschaften = useMemo(
    () => mannschaften.filter(m => m.saison === selectedSaison && vereinSichtbar(m.vereinId || m.clubId || '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mannschaften, selectedSaison, userClubIds, currentClubId]
  );

  // Gemeldete Schützen ohne Mannschaft (je Disziplin), mit Grund
  const ohneMannschaft = useMemo(() => {
    if (!datenBereit || datenFehlen || !selectedSaison) return [];
    const schuetzeById = new Map(schuetzen.map(s => [s.id, s]));
    const imTeam = new Set<string>();
    for (const m of mannschaften) {
      if (m.saison === selectedSaison) for (const id of m.schuetzenIds || []) imTeam.add(`${m.disziplinId}_${id}`);
    }
    type Zeile = { schuetze: Shooter; disziplin: any; klasse: string; gruppe: string | null; grundRegel: string | null };
    const zeilen: Zeile[] = [];
    const gesehen = new Set<string>();
    for (const meldung of meldungen) {
      const key = `${meldung.disziplinId}_${meldung.schuetzeId}`;
      if (gesehen.has(key) || imTeam.has(key)) continue;
      gesehen.add(key);
      const schuetze = schuetzeById.get(meldung.schuetzeId);
      const disziplin = disziplinen.find(d => d.id === meldung.disziplinId);
      if (!schuetze || !disziplin) continue;
      const verein = getShooterClubId(schuetze);
      if (!verein || !vereinSichtbar(verein)) continue;
      const klasse = klasseFuer(schuetze, disziplin);
      if (klasse === 'Unbekannt') {
        zeilen.push({ schuetze, disziplin, klasse, gruppe: null, grundRegel: 'Die Altersklasse ist nicht bekannt (Geburtsjahr oder Geschlecht fehlen).' });
        continue;
      }
      const regel = ermittleRegelGruppe(disziplin.spoNummer || '', klasse);
      zeilen.push({ schuetze, disziplin, klasse, gruppe: regel.art === 'gruppe' ? regel.name : null, grundRegel: grundFuerRegel(regel) });
    }
    // Gruppengröße: Schützen ohne Mannschaft je Verein, Disziplin und Gruppe
    const groesse = new Map<string, number>();
    const gKey = (z: Zeile) => `${getShooterClubId(z.schuetze)}__${z.disziplin.id}__${z.gruppe}`;
    zeilen.forEach(z => { if (z.gruppe) groesse.set(gKey(z), (groesse.get(gKey(z)) || 0) + 1); });
    const mitGrund = zeilen.map(z => {
      let grund = z.grundRegel;
      if (!grund && z.gruppe) {
        const n = groesse.get(gKey(z)) || 0;
        grund = n < MANNSCHAFT_MAX_SCHUETZEN
          ? grundGruppeZuKlein(z.gruppe, n)
          : `In der Gruppe ${z.gruppe} sind ${n} Schützen ohne Mannschaft. Mit „Mannschaften automatisch bilden“ werden daraus Teams gebildet.`;
      }
      return { ...z, grund: grund || '' };
    });
    return mitGrund.sort((a, b) =>
      (parseFloat(a.disziplin.spoNummer || '0') || 0) - (parseFloat(b.disziplin.spoNummer || '0') || 0) ||
      schuetzeName(a.schuetze).localeCompare(schuetzeName(b.schuetze), 'de')
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datenBereit, datenFehlen, selectedSaison, schuetzen, mannschaften, meldungen, disziplinen, altersklassen, userClubIds, currentClubId, sportjahr]);

  const planAnfrage = async (modus: 'vorschau' | 'anwenden', erwartetSignatur?: string) => {
    const response = await authFetch('/api/km/mannschaften/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        saison: selectedSaison,
        modus,
        ...(erwartetSignatur ? { erwartetSignatur } : {}),
        ...(zielVerein ? { clubId: zielVerein } : {}),
        ...(selectedDisziplin ? { disziplinId: selectedDisziplin } : {}),
      })
    });
    const result = await response.json().catch(() => ({}));
    return { ok: response.ok && result.success, result };
  };

  const zeigeVorschau = async () => {
    if (!istOrga && !zielVerein) {
      toast(fehlerMeldung('Keine Vorschau', 'Es ist kein Verein gewählt.', 'Bitte wähle zuerst den Verein.'));
      return;
    }
    setIsGenerating(true);
    try {
      const { ok, result } = await planAnfrage('vorschau');
      if (ok) {
        setVorschau(result as Plan);
        setVorschauOffen(true);
      } else {
        toast(fehlerMeldung('Keine Vorschau', grundAus(result, 'Die Vorschau konnte nicht erstellt werden.'), 'Bitte versuche es noch einmal.'));
      }
    } catch (error) {
      logError('Vorschau error:', error);
      toast(fehlerMeldung('Keine Vorschau', grundAus(getErrorMessage(error)), 'Prüfe die Verbindung und versuche es noch einmal.'));
    } finally {
      setIsGenerating(false);
    }
  };

  const uebernehmen = async () => {
    setIsApplying(true);
    try {
      const { ok, result } = await planAnfrage('anwenden', vorschau?.signatur);
      if (ok) {
        const ohneAnzahl = Array.isArray(result.ohneMannschaft) ? result.ohneMannschaft.length : 0;
        toast({
          ...erfolg('Mannschaften gebildet', `${result.message || 'Die Mannschaften sind gebildet und gespeichert.'}${ohneAnzahl > 0 ? ` ${ohneAnzahl} ${ohneAnzahl === 1 ? 'Schütze ist' : 'Schützen sind'} ohne Mannschaft geblieben.` : ''}`)
        });
        setVorschauOffen(false);
        setVorschau(null);
        await loadData();
      } else if (result?.code === 'PLAN_GEAENDERT') {
        // Zwischenzeitlich hat sich etwas geändert: neue Vorschau holen, nichts wurde gespeichert
        toast(fehlerMeldung('Bitte noch einmal ansehen', grundAus(result), 'Es wurde nichts gespeichert. Bitte prüfe die Vorschau und bestätige noch einmal.'));
        const neu = await planAnfrage('vorschau');
        if (neu.ok) setVorschau(neu.result as Plan); else setVorschauOffen(false);
      } else {
        toast(fehlerMeldung('Mannschaften nicht gebildet', grundAus(result, 'Die Mannschaften konnten nicht gebildet werden.'), 'Bitte versuche es noch einmal.'));
      }
    } catch (error) {
      logError('Anwenden error:', error);
      toast(fehlerMeldung('Mannschaften nicht gebildet', grundAus(getErrorMessage(error)), 'Prüfe die Verbindung und versuche es noch einmal.'));
    } finally {
      setIsApplying(false);
    }
  };

  const zeigeFestHinweisEinmal = () => {
    if (festHinweisGezeigt.current) return;
    festHinweisGezeigt.current = true;
    toast({ title: 'Mannschaft ist jetzt fest', description: FEST_HINWEIS });
  };

  const updateMannschaft = async (mannschaftId: string, newSchuetzenIds: string[]) => {
    try {
      // Sofort State aktualisieren (optimistic update)
      setMannschaften(prev => prev.map(m =>
        m.id === mannschaftId ? { ...m, schuetzenIds: newSchuetzenIds } : m
      ));

      const response = await authFetch(`/api/km/mannschaften/${mannschaftId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schuetzenIds: newSchuetzenIds })
      });

      const result = await response.json().catch(() => ({}));

      if (response.ok) {
        const warnungen: string[] = Array.isArray(result.warnungen) ? result.warnungen : [];
        toast(erfolg('Mannschaft gespeichert', warnungen.length > 0 ? `Die Mannschaft ist aktualisiert. Hinweis: ${warnungen.join(' ')}` : `Die Mannschaft hat jetzt ${anzahlText(newSchuetzenIds.length, 'Schütze', 'Schützen')}.`));
        if (result.fixiert === true) {
          const vorher = mannschaften.find(m => m.id === mannschaftId);
          setMannschaften(prev => prev.map(m => m.id === mannschaftId ? { ...m, fixiert: true } : m));
          if (!vorher?.fixiert) zeigeFestHinweisEinmal();
        }
      } else {
        // Rollback bei Fehler
        loadData();
        toast(fehlerMeldung('Mannschaft nicht gespeichert', grundAus(result, 'Aktualisierung fehlgeschlagen.'), 'Deine Änderung wurde zurückgenommen.'));
      }
    } catch (error) {
      // Rollback bei Fehler
      loadData();
      toast(fehlerMeldung('Mannschaft nicht gespeichert', grundAus(error, 'Keine Verbindung zum Server.'), 'Deine Änderung wurde zurückgenommen.'));
    }
  };

  // ---- Schützen per Drag-and-drop (oder Auswahlfeld) zwischen Mannschaften verschieben ----
  const [ziehend, setZiehend] = useState<{ schuetzeId: string; vonId: string | null; vereinId: string; disziplinId: string } | null>(null);
  const [dropZiel, setDropZiel] = useState<string | null>(null);
  const [verschiebt, setVerschiebt] = useState(false);

  const vereinIdVon = (m: { vereinId?: string; clubId?: string }) => m.vereinId || m.clubId || '';

  const darfAblegen = (m: Mannschaft): boolean =>
    !!ziehend && !gesperrt && !verschiebt && m.id !== ziehend.vonId &&
    vereinIdVon(m) === ziehend.vereinId && m.disziplinId === ziehend.disziplinId;

  const verschiebeSchuetze = async (schuetzeId: string, vonId: string | null, nachId: string | null) => {
    if (verschiebt || gesperrt) return;
    const name = (() => {
      const s: any = schuetzen.find(x => x.id === schuetzeId);
      return s ? schuetzeName(s) : 'Der Schütze';
    })();
    setVerschiebt(true);
    try {
      const response = await authFetch('/api/km/mannschaften/verschieben', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schuetzeId, vonId, nachId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(fehlerMeldung('Schütze nicht verschoben', grundAus(result, 'Das Verschieben hat nicht geklappt.'), 'Es wurde nichts geändert.'));
        loadData();
        return;
      }
      setMannschaften(prev => prev.map(m => {
        if (m.id === vonId && Array.isArray(result.von)) return { ...m, schuetzenIds: result.von, fixiert: true };
        if (m.id === nachId && Array.isArray(result.nach)) return { ...m, schuetzenIds: result.nach, fixiert: true };
        return m;
      }));
      const warnungen: string[] = Array.isArray(result.warnungen) ? result.warnungen : [];
      const ziel = nachId ? mannschaften.find(m => m.id === nachId) : null;
      const ueberfuellt = Array.isArray(result.nach) && istUeberfuellt(result.nach);
      if (ueberfuellt) {
        toast({
          title: 'Mannschaft überfüllt',
          description: `${name} ist verschoben. Die Mannschaft hat jetzt ${result.nach.length} statt ${MANNSCHAFT_MAX_SCHUETZEN} Schützen. Bitte ziehe einen Schützen wieder heraus.`,
          variant: 'destructive',
        });
      } else {
        toast(erfolg(
          nachId ? 'Schütze verschoben' : 'Schütze entfernt',
          `${name} ist ${nachId ? `jetzt in der Mannschaft${ziel?.name ? ` „${ziel.name}“` : ''}` : 'jetzt ohne Mannschaft'}.${warnungen.length > 0 ? ` Hinweis: ${warnungen.join(' ')}` : ''} Die betroffenen Mannschaften sind jetzt fest.`
        ));
      }
    } catch (error) {
      toast(fehlerMeldung('Schütze nicht verschoben', grundAus(error, 'Keine Verbindung zum Server.'), 'Es wurde nichts geändert.'));
      loadData();
    } finally {
      setVerschiebt(false);
      setZiehend(null);
      setDropZiel(null);
    }
  };

  const startZiehen = (e: DragEvent, schuetzeId: string, vonId: string | null, vereinId: string, disziplinId: string) => {
    if (gesperrt || verschiebt) { e.preventDefault(); return; }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', schuetzeId);
    setZiehend({ schuetzeId, vonId, vereinId, disziplinId });
  };

  const leereMannschaftAnlegen = async () => {
    // Derselbe Verein wie beim automatischen Bilden (Vereinswechsel beachten)
    const verein = zielVerein;
    if (!verein) {
      toast({ title: 'Bitte Verein wählen', description: istOrga ? 'Wähle oben den Verein, für den du eine Mannschaft anlegen möchtest. Als KM-Orga geht das auch unter „Mannschaften verwalten“.' : 'Bitte zuerst den Verein wählen.', variant: 'destructive' });
      return;
    }
    try {
      // authFetch sendet das Anmelde-Token mit; die API verlangt es (sonst immer 401).
      const res = await authFetch('/api/km/mannschaften', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vereinId: verein,
          disziplinId: selectedDisziplin,
          wettkampfklassen: ['Unbekannt'],
          schuetzenIds: [],
          name: 'Neue Mannschaft',
          saison: selectedSaison
        })
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok) {
        toast(erfolg('Mannschaft angelegt', 'Die leere Mannschaft ist da. Mit „Bearbeiten“ kannst du Schützen hinzufügen.'));
        loadData();
      } else {
        toast(fehlerMeldung('Mannschaft nicht angelegt', grundAus(result, 'Die Mannschaft konnte nicht angelegt werden.'), 'Bitte versuche es noch einmal.'));
      }
    } catch {
      toast(fehlerMeldung('Mannschaft nicht angelegt', 'Keine Verbindung zum Server.', 'Prüfe deine Internetverbindung und versuche es noch einmal.'));
    }
  };

  if (authLoading || (hasKMAccess && saisonsLaden)) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mb-4"></div>
          <p className="text-lg text-gray-600">Lade Mannschaften...</p>
          <p className="text-sm text-gray-400 mt-2">Einen Moment bitte</p>
        </div>
      </div>
    );
  }

  if (!hasKMAccess) {
    return (
      <div className="container py-8 max-w-6xl mx-auto">
        <div className="text-center py-10">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Zugriff verweigert</h1>
          <Link href="/km" className="text-primary hover:text-primary/80">← Zurück</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-8 max-w-6xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-4 mb-4">
          <BackButton className="mr-2" fallbackHref="/km" />
        </div>

        {saisonFehler && (
          <div className="mb-4"><FehlerKarte titel="Saisons nicht geladen" meldung={saisonFehler} onRetry={() => loadSaisons()} /></div>
        )}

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
                  {saisons.map(saison => {
                    const isExpired = istMeldeschlussAbgelaufen(saison);
                    return (
                      <option
                        key={saison.id}
                        value={saison.id}
                        style={isExpired ? { color: '#999', backgroundColor: '#f5f5f5' } : {}}
                      >
                        {saison.name}{isExpired ? ' - Meldeschluss vorbei' : ''}
                      </option>
                    );
                  })}
                </select>
                {!saisonFehler && saisons.length === 0 && (
                  <p className="text-sm text-muted-foreground mt-2">Es gibt gerade keine aktive Saison.</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-primary">👥 Mannschaften KM</h1>
            <p className="text-muted-foreground">Mannschaften bilden und anpassen</p>
          </div>

          <div className="max-w-md">
            <KMClubSwitcher />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Mannschaften</CardTitle>
              <CardDescription>
                3er-Teams aus den Meldungen
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!selectedSaison && (
                <Card className="border-orange-200 bg-orange-50">
                  <CardContent className="pt-6">
                    <div className="text-center py-4">
                      <p className="text-orange-800 font-medium mb-2">⚠️ Bitte wähle zuerst eine Saison aus</p>
                      <p className="text-sm text-orange-600">Die Mannschaften werden erst nach der Saisonauswahl angezeigt.</p>
                    </div>
                  </CardContent>
                </Card>
              )}

              {selectedSaison && meldeschlussVorbei && (
                <div className="mb-4 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-900" role="status">
                  Der Meldeschluss ist vorbei. Mannschaften kann jetzt nur noch die KM-Orga ändern.
                </div>
              )}

              {selectedSaison && !datenBereit && (
                <p className="text-sm text-gray-500 py-4">Lade Mannschaften, Schützen und Meldungen …</p>
              )}

              {selectedSaison && datenBereit && datenFehlen && (
                <div className="mb-4">
                  <FehlerKarte
                    titel="Daten nicht vollständig geladen"
                    meldung={`Nicht geladen: ${ladeFehler.join(', ')}. Bilden und Bearbeiten sind gesperrt, bis alles geladen ist.`}
                    onRetry={() => loadData()}
                  />
                </div>
              )}

              {selectedSaison && datenBereit && !datenFehlen && (
              <div className="mb-4 space-y-3">
                <div className="flex flex-col gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">Disziplin wählen</label>
                    <select
                      value={selectedDisziplin}
                      onChange={(e) => setSelectedDisziplin(e.target.value)}
                      className="border rounded px-3 py-2 w-full"
                    >
                      <option value="">— Alle Disziplinen —</option>
                      {[...disziplinen].sort((a, b) => {
                        const numA = parseFloat(a.spoNummer || '0') || 0;
                        const numB = parseFloat(b.spoNummer || '0') || 0;
                        return numA - numB;
                      }).map(d => (
                        <option key={d.id} value={d.id}>{d.spoNummer ? `${d.spoNummer} - ` : ''}{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Button
                      onClick={zeigeVorschau}
                      disabled={isGenerating || gesperrt}
                      className="relative w-full sm:w-auto"
                    >
                      {isGenerating ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                          Prüfe...
                        </>
                      ) : (
                        '🚀 Mannschaften automatisch bilden'
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={!selectedDisziplin || gesperrt}
                      onClick={leereMannschaftAnlegen}
                      className="w-full sm:w-auto"
                    >
                      ➕ Leere Mannschaft anlegen
                    </Button>
                  </div>
                  {!selectedDisziplin && (
                    <p className="text-xs text-muted-foreground">💡 Für &quot;Leere Mannschaft anlegen&quot; bitte oben eine Disziplin auswählen</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Beim automatischen Bilden siehst du zuerst eine Vorschau. Es wird erst etwas geändert, wenn du auf „Übernehmen“ klickst.
                  </p>
                </div>
                {sichtbareMannschaften.length > 0 && (
                  <p className="text-sm text-gray-600 mt-2">
                    {sichtbareMannschaften.length} {userClubIds.length === 0 ? 'Mannschaften' : currentClubId ? 'Mannschaften für aktuellen Verein' : 'eigene Mannschaften'} vorhanden
                  </p>
                )}
              </div>
              )}

              {selectedSaison && datenBereit && !datenFehlen && (
              <div className="space-y-4">
                {sichtbareMannschaften.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    Noch keine Mannschaften. Klicke auf „Mannschaften automatisch bilden“.
                  </div>
                ) : (
                  sichtbareMannschaften.map(mannschaft => {
                    const verein = clubs.find(c => c.id === mannschaft.vereinId || c.id === mannschaft.clubId);
                    const disziplin = disziplinen.find(d => d.id === mannschaft.disziplinId);
                    const teamSchuetzen = mannschaft.schuetzenIds.map(id =>
                      schuetzen.find(s => s.id === id)
                    ).filter(Boolean);

                    const entferne = (id: string) =>
                      updateMannschaft(mannschaft.id, mannschaft.schuetzenIds.filter(x => x !== id));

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
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 mb-2">
                          <div className="flex-1">
                            <h3 className="font-semibold">
                              {verein?.name || `Verein-ID: ${mannschaft.vereinId || mannschaft.clubId}`} - {disziplin?.name || 'Disziplin nicht gefunden'}
                              {mannschaft.fixiert && (
                                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 align-middle">
                                  🔒 Fest
                                </span>
                              )}
                            </h3>
                            <p className="text-sm text-gray-600">
                              {(() => {
                                const berechnet = teamSchuetzen.map(schuetze => klasseFuer(schuetze, disziplin));
                                const unique = [...new Set(berechnet.filter(k => k !== 'Unbekannt'))];
                                return unique.length > 0 ? unique.join(', ') : 'Gemischte Klassen';
                              })()}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={gesperrt}
                              title="Fest: wird beim automatischen Bilden nicht verändert oder gelöscht"
                              onClick={async () => {
                                const neu = !mannschaft.fixiert;
                                try {
                                  const response = await authFetch(`/api/km/mannschaften/${mannschaft.id}`, {
                                    method: 'PUT',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ fixiert: neu })
                                  });
                                  if (response.ok) {
                                    setMannschaften(prev => prev.map(m => m.id === mannschaft.id ? { ...m, fixiert: neu } : m));
                                    toast(erfolg(
                                      neu ? 'Mannschaft ist jetzt fest' : 'Mannschaft ist wieder frei',
                                      neu
                                        ? 'Beim automatischen Bilden bleibt diese Mannschaft unverändert, ihre Schützen werden nicht neu verteilt.'
                                        : 'Diese Mannschaft wird beim nächsten automatischen Bilden wieder neu zusammengestellt.'
                                    ));
                                  } else {
                                    const fehler = await response.json().catch(() => ({}));
                                    toast(fehlerMeldung(neu ? 'Mannschaft nicht fest gesetzt' : 'Mannschaft nicht gelöst', grundAus(fehler, 'Speichern fehlgeschlagen.'), 'Bitte versuche es noch einmal.'));
                                  }
                                } catch {
                                  toast(fehlerMeldung(neu ? 'Mannschaft nicht fest gesetzt' : 'Mannschaft nicht gelöst', 'Keine Verbindung zum Server.', 'Prüfe deine Internetverbindung und versuche es noch einmal.'));
                                }
                              }}
                              className="w-full sm:w-auto"
                            >
                              {mannschaft.fixiert ? '🔓 Lösen' : '🔒 Fest'}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={gesperrt}
                              onClick={() => setEditingTeam(editingTeam === mannschaft.id ? null : mannschaft.id)}
                              className="w-full sm:w-auto"
                            >
                              {editingTeam === mannschaft.id ? 'Fertig' : 'Bearbeiten'}
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={gesperrt}
                              onClick={async () => {
                                if (confirm(mannschaft.fixiert ? 'Diese Mannschaft ist FEST. Wirklich löschen?' : 'Mannschaft wirklich löschen?')) {
                                  try {
                                    const response = await authFetch(`/api/km/mannschaften/${mannschaft.id}`, {
                                      method: 'DELETE'
                                    });
                                    if (response.ok) {
                                      toast(erfolg('Mannschaft gelöscht', `${mannschaft.name || 'Die Mannschaft'} wurde gelöscht.`));
                                      // Sofort aus State entfernen
                                      setMannschaften(prev => prev.filter(m => m.id !== mannschaft.id));
                                    } else {
                                      const fehler = await response.json().catch(() => ({}));
                                      toast(fehlerMeldung('Mannschaft nicht gelöscht', grundAus(fehler, 'Löschen fehlgeschlagen.'), 'Bitte versuche es noch einmal.'));
                                    }
                                  } catch (error) {
                                    toast(fehlerMeldung('Mannschaft nicht gelöscht', 'Keine Verbindung zum Server.', 'Prüfe deine Internetverbindung und versuche es noch einmal.'));
                                  }
                                }
                              }}
                              className="w-full sm:w-auto"
                            >
                              🗑️
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {mannschaft.schuetzenIds.map((schuetzeId, index) => {
                            const schuetze = schuetzen.find(s => s.id === schuetzeId);
                            // Schütze ohne Datensatz: sichtbar machen, damit er entfernt werden kann
                            if (!schuetze) {
                              return (
                                <div key={`${schuetzeId}-${index}`} className="flex items-center justify-between p-2 bg-red-50 border border-red-200 rounded">
                                  <span className="text-sm text-red-700">Schütze nicht gefunden (ID {schuetzeId})</span>
                                  <Button size="sm" variant="destructive" disabled={gesperrt} onClick={() => entferne(schuetzeId)}>
                                    Entfernen
                                  </Button>
                                </div>
                              );
                            }
                            // Finde die entsprechende Meldung für VM-Ergebnis und Altersklasse
                            const meldung = meldungen.find(m =>
                              m.schuetzeId === schuetze.id &&
                              m.disziplinId === mannschaft.disziplinId
                            );

                            return (
                            <div
                              key={`${schuetzeId}-${index}`}
                              className={`flex items-center justify-between gap-2 p-2 bg-gray-50 rounded ${gesperrt ? '' : 'cursor-grab active:cursor-grabbing'} ${ziehend?.schuetzeId === schuetze.id ? 'opacity-50' : ''}`}
                              draggable={!gesperrt && !verschiebt}
                              onDragStart={(e) => startZiehen(e, schuetze.id, mannschaft.id, vereinIdVon(mannschaft), mannschaft.disziplinId)}
                              onDragEnd={() => { setZiehend(null); setDropZiel(null); }}
                            >
                              <div>
                                <span>
                                  {schuetze.firstName && schuetze.lastName
                                    ? `${schuetze.firstName} ${schuetze.lastName}`
                                    : schuetze.name || 'Unbekannt'
                                  } ({schuetze.birthYear}, {schuetze.gender === 'male' ? 'm' : schuetze.gender === 'female' ? 'w' : '?'})
                                </span>
                                <div className="text-xs text-green-600 font-medium">
                                  VM: {meldung?.vmErgebnis?.ringe ? `${formatRingen(Number(meldung.vmErgebnis.ringe))} Ringe` : 'Noch kein VM-Ergebnis'}
                                </div>
                                <div className="text-xs text-blue-600">
                                  AK: {klasseFuer(schuetze, disziplin)}
                                </div>
                                {!meldung && (
                                  <div className="text-xs text-orange-700 font-medium">⚠ nicht mehr gemeldet</div>
                                )}
                              </div>
                              {!gesperrt && (() => {
                                const ziele = mannschaften.filter(m =>
                                  m.saison === selectedSaison && m.id !== mannschaft.id &&
                                  vereinIdVon(m) === vereinIdVon(mannschaft) && m.disziplinId === mannschaft.disziplinId
                                );
                                if (ziele.length === 0) return null;
                                return (
                                  <select
                                    aria-label={`${schuetzeName(schuetze)} verschieben`}
                                    className="max-w-[9rem] rounded border border-gray-300 bg-white p-1 text-xs"
                                    value=""
                                    disabled={verschiebt}
                                    onChange={(e) => {
                                      const ziel = e.target.value;
                                      if (ziel) verschiebeSchuetze(schuetze.id, mannschaft.id, ziel === '__ohne__' ? null : ziel);
                                    }}
                                  >
                                    <option value="">Verschieben …</option>
                                    {ziele.map((m, i) => (
                                      <option key={m.id} value={m.id}>
                                        {m.name || `Mannschaft ${i + 1}`} ({m.schuetzenIds.length})
                                      </option>
                                    ))}
                                    <option value="__ohne__">Ohne Mannschaft</option>
                                  </select>
                                );
                              })()}
                              {(editingTeam === mannschaft.id || !meldung) && (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={gesperrt}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    entferne(schuetze.id);
                                  }}
                                >
                                  Entfernen
                                </Button>
                              )}
                            </div>
                            );
                          })}
                        </div>

                        {editingTeam === mannschaft.id && !gesperrt && (() => {
                          const disz = disziplinen.find(d => d.id === mannschaft.disziplinId);
                          const voll = mannschaft.schuetzenIds.length >= MANNSCHAFT_MAX_SCHUETZEN;
                          // Gleiche Mannschaftsregeln wie das automatische Bilden
                          const { passend, andereKlasse } = ermittleKandidaten({
                            mannschaft,
                            mannschaften,
                            schuetzen,
                            meldungen,
                            spoNummer: disz?.spoNummer,
                            klasseVon: (s) => klasseFuer(s, disz),
                            vereinVon: (s) => getShooterClubId(s),
                          });
                          // KM-Orga/Admin dürfen auch andere Klassen aufnehmen (mit Hinweis), Sportleiter nur passende
                          const anbieten = istOrga ? [...passend, ...andereKlasse] : passend;
                          const nameVon = (s: any) => (s.firstName && s.lastName ? `${s.firstName} ${s.lastName}` : s.name || 'Unbekannt');
                          return (
                            <div className="mt-4 p-3 bg-blue-50 rounded">
                              <h4 className="font-medium mb-2">Schütze hinzufügen:</h4>
                              {voll ? (
                                <p className="text-sm text-gray-700">
                                  Die Mannschaft ist mit {MANNSCHAFT_MAX_SCHUETZEN} Schützen voll. Entferne zuerst einen Schützen, um jemand anderen aufzunehmen.
                                </p>
                              ) : (
                                <div className="space-y-2 max-h-64 overflow-y-auto">
                                  {anbieten.map(schuetze => (
                                    <button
                                      key={schuetze.id}
                                      className="block w-full text-left p-2 hover:bg-blue-100 rounded text-sm"
                                      onClick={() => updateMannschaft(mannschaft.id, [...mannschaft.schuetzenIds, schuetze.id])}
                                    >
                                      <span>{nameVon(schuetze)} ({schuetze.birthYear}, {schuetze.gender === 'male' ? 'm' : 'w'})</span>
                                      <div className="text-xs text-gray-500">
                                        AK: {klasseFuer(schuetze, disz)}
                                        {andereKlasse.some(a => a.id === schuetze.id) && <span className="ml-2 text-orange-600">⚠ andere Klasse als im Team</span>}
                                      </div>
                                    </button>
                                  ))}
                                  {anbieten.length === 0 && (
                                    <div className="text-xs text-gray-600 p-2">
                                      Kein weiterer Schütze verfügbar. Es werden nur Schützen dieses Vereins angeboten, die für diese Disziplin gemeldet und noch in keiner anderen Mannschaft dieser Disziplin sind.
                                    </div>
                                  )}
                                </div>
                              )}
                              {!voll && !istOrga && andereKlasse.length > 0 && (
                                <p className="text-xs text-gray-600 mt-2">
                                  {andereKlasse.length} weitere gemeldete {andereKlasse.length === 1 ? 'Schütze passt' : 'Schützen passen'} nach den Mannschaftsregeln nicht in diese Mannschaft (andere Altersklasse oder Gruppe): {andereKlasse.slice(0, 5).map(nameVon).join(', ')}{andereKlasse.length > 5 ? ' …' : ''}. Das kann die KM-Orga bei Bedarf ändern.
                                </p>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })
                )}
              </div>
              )}
            </CardContent>
          </Card>

          {selectedSaison && datenBereit && !datenFehlen && ohneMannschaft.length > 0 && (
            <Card
              className={ziehend?.vonId && dropZiel === '__ohne__' ? 'ring-2 ring-blue-500 bg-blue-50' : ziehend?.vonId ? 'ring-1 ring-blue-300 border-dashed' : ''}
              onDragOver={(e) => {
                if (!ziehend?.vonId || gesperrt || verschiebt) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dropZiel !== '__ohne__') setDropZiel('__ohne__');
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dropZiel === '__ohne__') setDropZiel(null);
              }}
              onDrop={(e) => {
                if (!ziehend?.vonId || gesperrt || verschiebt) return;
                e.preventDefault();
                verschiebeSchuetze(ziehend.schuetzeId, ziehend.vonId, null);
              }}
            >
              <CardHeader>
                <CardTitle>Noch ohne Mannschaft</CardTitle>
                <CardDescription>Gemeldete Schützen, die in ihrer Disziplin in keiner Mannschaft stehen. Du kannst einen Schützen auf eine Mannschaft ziehen. Ziehst du einen Schützen aus einer Mannschaft hierher, steht er wieder ohne Mannschaft da.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {ohneMannschaft.map(z => (
                    <li
                      key={`${z.disziplin.id}_${z.schuetze.id}`}
                      className={`p-2 bg-gray-50 rounded text-sm ${gesperrt ? '' : 'cursor-grab active:cursor-grabbing'} ${ziehend?.schuetzeId === z.schuetze.id ? 'opacity-50' : ''}`}
                      draggable={!gesperrt && !verschiebt}
                      onDragStart={(e) => startZiehen(e, z.schuetze.id, null, getShooterClubId(z.schuetze) || '', z.disziplin.id)}
                      onDragEnd={() => { setZiehend(null); setDropZiel(null); }}
                    >
                      <div className="font-medium">
                        {schuetzeName(z.schuetze)} <span className="font-normal text-gray-600">– {z.disziplin.name}</span>
                      </div>
                      <div className="text-xs text-blue-600">Altersklasse: {z.klasse}</div>
                      <div className="text-xs text-gray-600">{z.grund}</div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <div>
          <Card>
            <CardHeader>
              <CardTitle>📋 Anleitung</CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-3">
              <div className="p-3 bg-blue-50 rounded">
                <strong>🚀 So bildest du Mannschaften:</strong>
                <ol className="list-decimal pl-5 mt-2 space-y-1">
                  <li>Klicke auf „Mannschaften automatisch bilden“</li>
                  <li>Du siehst zuerst eine Vorschau. Es wird noch nichts gespeichert.</li>
                  <li>Mit „Übernehmen“ werden die Mannschaften angelegt</li>
                  <li>Oder: Disziplin wählen und „Leere Mannschaft anlegen“</li>
                </ol>
              </div>

              <div className="p-3 bg-green-50 rounded">
                <strong>✏️ Mannschaften bearbeiten:</strong>
                <ol className="list-decimal pl-5 mt-2 space-y-1">
                  <li>Klicke bei einer Mannschaft auf „Bearbeiten“</li>
                  <li>Zum Entfernen: „Entfernen“ neben dem Schützennamen</li>
                  <li>Zum Hinzufügen: Schütze aus der Liste darunter anklicken</li>
                  <li>Änderungen werden sofort gespeichert. Die Mannschaft ist dann „fest“.</li>
                </ol>
              </div>

              <div className="p-3 bg-yellow-50 rounded">
                <strong>⚡ Wichtige Regeln:</strong>
                <ul className="list-disc pl-5 mt-2 space-y-1">
                  <li>Eine Mannschaft besteht aus höchstens 3 Schützen; gewertet wird sie mit 3</li>
                  <li>Welche Schützen zusammen in eine Mannschaft dürfen, legen die Mannschaftsregeln der Disziplin fest (zum Beispiel „Senioren I-II gemischt“)</li>
                  <li>Schützen mit VM-Ergebnis werden zuerst eingeteilt, die übrigen danach</li>
                  <li>Mannschaften mit „🔒 Fest“ bleiben beim automatischen Bilden unverändert</li>
                  <li>Nach dem Meldeschluss kann nur noch die KM-Orga Mannschaften ändern</li>
                </ul>
              </div>

              <div className="mt-4 p-2 bg-gray-100 dark:bg-gray-200 rounded text-xs text-gray-800 dark:text-gray-900">
                <strong>💡 Tipp:</strong> Bilde die Mannschaften zuerst automatisch und ändere dann einzelne Mannschaften von Hand.
              </div>
            </CardContent>
          </Card>

          {istOrga && (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Mannschaftsregeln</CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-2">
              <Link href="/km-orga/mannschaftsregeln" className="block">
                <Button size="sm" variant="outline" className="w-full mb-3">⚙️ Regeln ansehen</Button>
              </Link>
              <div className="p-3 bg-blue-50 rounded">
                <p className="font-medium text-blue-800 mb-2">ℹ️ Die Regeln gelten automatisch</p>
                <p className="text-blue-700 text-xs">
                  Die Mannschaftsregeln sind im Programm hinterlegt. Sie gelten für das automatische Bilden und für das Bearbeiten von Hand.
                </p>
              </div>
            </CardContent>
          </Card>
          )}
        </div>
      </div>

      <Dialog open={vorschauOffen} onOpenChange={(offen) => { if (!isApplying) setVorschauOffen(offen); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Mannschaften automatisch bilden</DialogTitle>
            <DialogDescription>Das ist eine Vorschau. Es ist noch nichts gespeichert.</DialogDescription>
          </DialogHeader>
          {vorschau && (
            <div className="space-y-4 text-sm">
              {vorschau.warnungen.length > 0 && (
                <div className="rounded border border-yellow-300 bg-yellow-50 p-3 text-yellow-900 space-y-1">
                  {vorschau.warnungen.map((w, i) => <p key={i}>⚠ {w}</p>)}
                </div>
              )}

              {vorschau.neueTeams.length === 0 ? (
                <div className="rounded border bg-gray-50 p-3">
                  Es können keine neuen Mannschaften gebildet werden. Bestehende Mannschaften bleiben, wie sie sind.
                </div>
              ) : (
                <div>
                  <h4 className="font-semibold mb-2">
                    {vorschau.neueTeams.length === 1 ? '1 neue Mannschaft' : `${vorschau.neueTeams.length} neue Mannschaften`}
                  </h4>
                  <ul className="space-y-2">
                    {vorschau.neueTeams.map((t, i) => (
                      <li key={i} className="rounded border p-2">
                        <div className="font-medium">{t.name}</div>
                        <div className="text-xs text-gray-600">
                          {t.schuetzen.map(s => `${s.name} (${s.vm !== null ? `VM ${formatRingen(s.vm)}` : 'kein VM-Ergebnis'})`).join(', ')}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {vorschau.ersetzt.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">
                    {vorschau.ersetzt.length === 1 ? 'Diese bestehende Mannschaft wird ersetzt' : `Diese ${vorschau.ersetzt.length} bestehenden Mannschaften werden ersetzt`}
                  </h4>
                  <ul className="space-y-1">
                    {vorschau.ersetzt.map(t => (
                      <li key={t.teamId} className="text-xs">
                        <span className="font-medium">{t.name}</span>
                        {t.schuetzen.length > 0 && <span className="text-gray-600"> ({t.schuetzen.join(', ')})</span>}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-gray-500 mt-1">Von den ersetzten Mannschaften wird eine Sicherungskopie angelegt.</p>
                </div>
              )}

              {vorschau.bleibenFest.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Diese Mannschaften sind fest und bleiben, wie sie sind</h4>
                  <ul className="space-y-1">
                    {vorschau.bleibenFest.map(t => <li key={t.teamId} className="text-xs">🔒 {t.name}</li>)}
                  </ul>
                </div>
              )}

              {vorschau.ohneMannschaft.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Ohne Mannschaft bleiben</h4>
                  <ul className="space-y-2">
                    {vorschau.ohneMannschaft.map((o, i) => (
                      <li key={`${o.schuetzeId}-${i}`} className="text-xs">
                        <span className="font-medium">{o.name}</span> <span className="text-gray-600">– {o.disziplinName}</span>
                        <div className="text-gray-600">{o.grund}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {vorschau.uebersprungen.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Nicht berücksichtigt, weil Daten fehlen</h4>
                  <ul className="space-y-2">
                    {vorschau.uebersprungen.map((o, i) => (
                      <li key={`${o.schuetzeId}-${i}`} className="text-xs">
                        <span className="font-medium">{o.name}</span>
                        <div className="text-gray-600">{o.grund}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setVorschauOffen(false)} disabled={isApplying}>
              Abbrechen
            </Button>
            {vorschau && vorschau.neueTeams.length > 0 && (
              <Button onClick={uebernehmen} disabled={isApplying || gesperrt} title={gesperrt ? 'Gerade nicht möglich: Daten fehlen oder der Meldeschluss ist vorbei.' : undefined}>
                {isApplying ? 'Speichere...' : 'Übernehmen'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function KMMannschaften() {
  return (
    <KMProvider>
      <KMMannschaftenContent />
    </KMProvider>
  );
}
