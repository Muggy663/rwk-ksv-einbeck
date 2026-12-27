// src/app/mitglieder/import/page.tsx — Mitcom-Import (zentral bei den Mitgliedern)
// Ablauf: Verein wählen, Datei einlesen, Vorschau prüfen (je Mitglied und Feld übernehmen oder überspringen),
// dann erst schreiben. Vorhandene Daten werden nie ohne Bestätigung geändert.
"use client";
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { logError, logInfo } from '@/lib/utils/secure-logger';
import { useClubContext } from '@/contexts/ClubContext';
import { useAuthContext } from '@/components/auth/AuthContext';
import { getMemberPermissions, isClubAllowed } from '@/lib/permissions/memberPermissions';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BackButton } from '@/components/ui/back-button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, Info, Loader2, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { erfolg, fehler as fehlerToast, info, anzahlText } from '@/lib/ui/rueckmeldung';
import { db } from '@/lib/firebase/config';
import { collection, doc, getDocFromServer, query, where } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { inBloecke } from '@/lib/utils/batch-chunks';
import { holeAuthToken } from '@/lib/members/client-token';
import { mitgliedsnummerAnzeige } from '@/lib/members/stammdaten';
import {
  leseMitcomZeilen,
  ordneZu,
  erstelleSchreibplan,
  aenderungenFuerZeile,
  istFeldUebernommen,
  zielFuerZeile,
  NEU_ANLEGEN,
  type BestehendesMitglied,
  type Entscheidung,
  type FeldName,
  type ImportStatus,
  type Schreibung,
  type VorschauZeile,
  type Zeilenhinweis,
} from '@/lib/members/import-vergleich';
import * as XLSX from 'xlsx';

/** So viele Mitglieder werden gleichzeitig an den Server geschickt. */
const BLOCKGROESSE = 5;

interface ClubOption {
  id: string;
  name: string;
}

interface Ergebnis {
  neu: number;
  geaendert: number;
  reaktiviert: number;
  unveraendert: number;
  uebersprungen: Zeilenhinweis[];
  fehler: Zeilenhinweis[];
  hinweise: string[];
}

const STATUS_TEXT: Record<ImportStatus, string> = {
  neu: 'Neu',
  unveraendert: 'Unverändert',
  abweichungen: 'Abweichungen',
  war_geloescht: 'War gelöscht',
  unklar: 'Unklar',
  fehler: 'Fehler',
  uebersprungen: 'Übersprungen',
};

const STATUS_FARBE: Record<ImportStatus, string> = {
  neu: 'bg-blue-100 text-blue-700',
  unveraendert: 'bg-gray-100 text-gray-600',
  abweichungen: 'bg-amber-100 text-amber-800',
  war_geloescht: 'bg-purple-100 text-purple-700',
  unklar: 'bg-orange-100 text-orange-800',
  fehler: 'bg-red-100 text-red-700',
  uebersprungen: 'bg-gray-100 text-gray-500',
};

const geschlechtText = (g: string) => (g === 'male' ? 'männlich' : g === 'female' ? 'weiblich' : '—');

function mitgliedText(b: BestehendesMitglied): string {
  const teile = [`${b.firstName || ''} ${b.lastName || ''}`.trim() || b.id];
  if (b.birthYear) teile.push(`Jg. ${b.birthYear}`);
  if (b.mitgliedsnummer) teile.push(`Nr. ${mitgliedsnummerAnzeige(b.mitgliedsnummer)}`);
  if (b.isActive === false) teile.push('gelöscht');
  return teile.join(' · ');
}

async function sendeAnApi(
  token: string,
  s: Schreibung
): Promise<{ ok: true; altersklassen?: { geaendert: number; teamsBetroffen: { teamId: string; name: string }[] } } | { ok: false; grund: string }> {
  try {
    const res = await fetch(s.id ? `/api/members/${s.id}` : '/api/members', {
      method: s.id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(s.daten),
    });
    let json: any = null;
    try {
      json = await res.json();
    } catch {
      /* Antwort ohne Inhalt */
    }
    if (!res.ok || !json?.success) {
      return { ok: false, grund: json?.error || `Der Server hat den Fehler ${res.status} gemeldet.` };
    }
    return { ok: true, altersklassen: json.altersklassen };
  } catch {
    return { ok: false, grund: 'Keine Verbindung zum Server. Bitte prüfe dein Internet.' };
  }
}

export default function MitgliederImportPage() {
  const { user, userAppPermissions, loading: loadingAuth, loadingAppPermissions } = useAuthContext();
  const { representedClubs, activeClubId, isLoading: loadingClubContext } = useClubContext();
  const { toast } = useToast();

  const permissions = useMemo(
    () => getMemberPermissions(userAppPermissions, user?.email),
    [userAppPermissions, user?.email]
  );

  // Vereine, die der Nutzer importieren darf
  const [alleVereine, setAlleVereine] = useState<ClubOption[]>([]);
  const [vereineFehler, setVereineFehler] = useState<string | null>(null);
  const [ladeVereine, setLadeVereine] = useState(false);
  const [clubId, setClubId] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [zeilen, setZeilen] = useState<VorschauZeile[]>([]);
  const [bestehende, setBestehende] = useState<BestehendesMitglied[]>([]);
  const [entscheidungen, setEntscheidungen] = useState<Record<number, Entscheidung>>({});
  const [filter, setFilter] = useState<'alle' | ImportStatus>('alle');
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [fortschritt, setFortschritt] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const [leseFehler, setLeseFehler] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'preview' | 'done'>('upload');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Admin und KM-Orga: alle Vereine laden (müssen einen wählen)
  useEffect(() => {
    if (!permissions.canEdit || !permissions.canViewAllClubs) return;
    let abgebrochen = false;
    (async () => {
      setLadeVereine(true);
      setVereineFehler(null);
      try {
        const snap = await getDocsRobust(collection(db, 'clubs'));
        if (abgebrochen) return;
        const liste = snap.docs
          .map((d) => ({ id: d.id, name: String((d.data() as any).name || '') }))
          .filter((c) => c.name)
          .sort((a, b) => a.name.localeCompare(b.name, 'de'));
        setAlleVereine(liste);
      } catch (err) {
        logError('Vereine laden fehlgeschlagen:', err);
        if (!abgebrochen) setVereineFehler('Die Vereine konnten nicht geladen werden. Bitte lade die Seite neu.');
      } finally {
        if (!abgebrochen) setLadeVereine(false);
      }
    })();
    return () => {
      abgebrochen = true;
    };
  }, [permissions.canEdit, permissions.canViewAllClubs]);

  const vereinsOptionen: ClubOption[] = useMemo(() => {
    if (!permissions.canEdit) return [];
    if (permissions.canViewAllClubs) return alleVereine;
    // Sportleiter: nur Vereine, in denen er Sportleiter ist
    return representedClubs
      .filter((c) => isClubAllowed(permissions, c.id))
      .map((c) => ({ id: c.id, name: c.name || c.id }));
  }, [permissions, alleVereine, representedClubs]);

  // Sportleiter mit einem einzigen Verein: automatisch wählen. Sonst Vorauswahl nur aus dem aktiven Verein.
  useEffect(() => {
    if (clubId || permissions.canViewAllClubs) return;
    if (vereinsOptionen.length === 1) setClubId(vereinsOptionen[0].id);
    else if (activeClubId && vereinsOptionen.some((c) => c.id === activeClubId)) setClubId(activeClubId);
  }, [clubId, permissions.canViewAllClubs, vereinsOptionen, activeClubId]);

  const clubName = vereinsOptionen.find((c) => c.id === clubId)?.name || '';
  const clubErlaubt = !!clubId && vereinsOptionen.some((c) => c.id === clubId) && isClubAllowed(permissions, clubId);

  const byId = useMemo(() => new Map(bestehende.map((b) => [b.id, b])), [bestehende]);

  const reset = useCallback(() => {
    setStep('upload');
    setFileName(null);
    setZeilen([]);
    setBestehende([]);
    setEntscheidungen({});
    setErgebnis(null);
    setLeseFehler(null);
    setFilter('alle');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const parseExcel = useCallback(
    async (file: File) => {
      if (!clubErlaubt) {
        toast({ title: 'Verein auswählen', description: 'Bitte wähle zuerst den Verein, für den du importierst.', variant: 'destructive' });
        return;
      }
      setIsParsing(true);
      setLeseFehler(null);
      setErgebnis(null);
      // Fehler steht im roten Kasten auf der Seite und kommt zusätzlich als Meldung, damit man ihn sicher sieht.
      const zeigeLeseFehler = (text: string) => {
        setLeseFehler(text);
        toast(fehlerToast('Datei nicht eingelesen', text));
      };
      try {
        // Bestehende Daten vom Server laden. Ohne diese Daten wird nicht importiert (sonst gäbe es Doppelte).
        let clubSnap;
        let shootersSnap;
        try {
          clubSnap = await getDocFromServer(doc(db, 'clubs', clubId));
          shootersSnap = await getDocsRobust(query(collection(db, 'shooters'), where('clubId', '==', clubId)));
        } catch (err) {
          logError('Import: Serverdaten konnten nicht geladen werden:', err);
          zeigeLeseFehler('Die vorhandenen Mitglieder konnten nicht geladen werden. Es wurde nichts geändert. Bitte prüfe dein Internet und versuche es noch einmal.');
          return;
        }

        const clubNumber: string = clubSnap.exists() ? String((clubSnap.data() as any).clubNumber || '') : '';
        const vereinsnummer = clubNumber ? clubNumber.split('-')[1] || '' : '';
        if (!vereinsnummer && !permissions.canViewAllClubs) {
          // Sportleiter: ohne Vereinsnummer lässt sich nicht prüfen, ob die Datei nur Mitglieder des eigenen Vereins enthält
          zeigeLeseFehler('Für diesen Verein ist keine Vereinsnummer (08-XXX) hinterlegt. Ohne sie kann die App nicht prüfen, ob die Datei nur Mitglieder deines Vereins enthält. Der Import ist deshalb gesperrt. Bitte sag dem Administrator Bescheid, er trägt sie ein.');
          return;
        }
        if (!vereinsnummer) {
          toast({
            title: 'Keine Vereinsnummer hinterlegt',
            description: 'Für diesen Verein ist keine Vereinsnummer (08-XXX) eingetragen. Deshalb wird nicht geprüft, ob Mitglieder zu einem anderen Verein gehören. Bitte sag dem Administrator Bescheid.',
            variant: 'destructive',
          });
        }

        let rows: any[][];
        try {
          const buffer = await file.arrayBuffer();
          const wb = XLSX.read(buffer, { type: 'array' });
          rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
        } catch (err) {
          logError('Excel-Parse-Fehler:', err);
          zeigeLeseFehler('Die Datei konnte nicht gelesen werden. Ist es wirklich eine Excel-Datei aus Mitcom?');
          return;
        }

        const gelesen = leseMitcomZeilen(rows, { vereinsnummer });
        if (!gelesen.ok) {
          zeigeLeseFehler(gelesen.fehler);
          return;
        }

        const vorhandene: BestehendesMitglied[] = shootersSnap.docs.map((d) => {
          const x = d.data() as any;
          return {
            id: d.id,
            firstName: x.firstName,
            lastName: x.lastName,
            mitgliedsnummer: x.mitgliedsnummer ? String(x.mitgliedsnummer) : undefined,
            verbandsnummer: x.verbandsnummer ? String(x.verbandsnummer) : undefined,
            birthYear: x.birthYear,
            gender: x.gender,
            email: x.email,
            telefon: x.telefon,
            isActive: x.isActive,
          };
        });

        setBestehende(vorhandene);
        setZeilen(ordneZu(gelesen.datensaetze, vorhandene));
        setEntscheidungen({});
        setStep('preview');
        toast(info('Datei eingelesen', `${anzahlText(gelesen.datensaetze.length, 'Zeile', 'Zeilen')} aus ${file.name} gefunden. Prüfe jetzt die Vorschau. Es wurde noch nichts gespeichert.`));
      } finally {
        setIsParsing(false);
      }
    },
    [clubErlaubt, clubId, toast]
  );

  const handleFile = useCallback(
    (file: File) => {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (!['xls', 'xlsx'].includes(ext || '')) {
        toast({
          title: 'Falsches Dateiformat',
          description: 'Bitte nimm eine Excel-Datei (.xls oder .xlsx). PDF und CSV gehen nicht.',
          variant: 'destructive',
        });
        return;
      }
      setFileName(file.name);
      parseExcel(file);
    },
    [parseExcel, toast]
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  // ---- Entscheidungen ----
  const aendereEntscheidung = (index: number, teil: Partial<Entscheidung>) =>
    setEntscheidungen((prev) => ({ ...prev, [index]: { ...prev[index], ...teil } }));

  const setzeFeld = (index: number, feld: FeldName, wert: boolean) =>
    setEntscheidungen((prev) => ({
      ...prev,
      [index]: { ...prev[index], felder: { ...prev[index]?.felder, [feld]: wert } },
    }));

  const waehleKandidat = (index: number, auswahlId: string) =>
    // Neue Auswahl: alte Feld-Entscheidungen und Wiederaktivierung zurücksetzen
    setEntscheidungen((prev) => ({ ...prev, [index]: { auswahlId, felder: {}, reaktivieren: false } }));

  /** Setzt alle Abweichungen (Felder mit altem Wert) auf übernehmen oder überspringen. Leere Felder bleiben unberührt. */
  const alleAbweichungen = (uebernehmen: boolean) =>
    setEntscheidungen((prev) => {
      const neu = { ...prev };
      for (const z of zeilen) {
        const aenderungen = aenderungenFuerZeile(z, prev[z.index], byId).filter((a) => a.art === 'abweichung');
        if (aenderungen.length === 0) continue;
        const felder = { ...prev[z.index]?.felder };
        for (const a of aenderungen) felder[a.feld] = uebernehmen;
        neu[z.index] = { ...prev[z.index], felder };
      }
      return neu;
    });

  const plan = useMemo(
    () => erstelleSchreibplan(zeilen, entscheidungen, bestehende, clubId),
    [zeilen, entscheidungen, bestehende, clubId]
  );

  const anzahl = useMemo(() => {
    const n: Record<ImportStatus, number> = { neu: 0, unveraendert: 0, abweichungen: 0, war_geloescht: 0, unklar: 0, fehler: 0, uebersprungen: 0 };
    zeilen.forEach((z) => { n[z.status]++; });
    return n;
  }, [zeilen]);

  const anzahlReaktiviert = plan.aenderungen.filter((a) => a.reaktiviert).length;
  const anzahlFelder = plan.aenderungen.reduce((s, a) => s + a.felder.length, 0);
  const hatAbweichungen = zeilen.some((z) => aenderungenFuerZeile(z, entscheidungen[z.index], byId).some((a) => a.art === 'abweichung'));

  // ---- Schreiben ----
  const runImport = async () => {
    setConfirmOpen(false);
    if (!clubErlaubt) return;
    setIsImporting(true);
    setFortschritt(0);
    const fehler: Zeilenhinweis[] = [...plan.fehler];
    const hinweise: string[] = [];
    let neu = 0;
    let geaendert = 0;
    let reaktiviert = 0;

    try {
      const token = await holeAuthToken();
      if (!token) {
        fehler.push({ zeilenIndex: -1, name: 'Import', grund: 'Du bist nicht mehr angemeldet. Es wurde nichts geändert. Bitte melde dich neu an.' });
        return;
      }

      const aufgaben: Schreibung[] = [...plan.neu, ...plan.aenderungen];
      let erledigt = 0;
      for (const block of inBloecke(aufgaben, BLOCKGROESSE)) {
        const antworten = await Promise.all(block.map((s) => sendeAnApi(token, s)));
        antworten.forEach((a, i) => {
          const s = block[i];
          if (a.ok) {
            if (s.id) {
              geaendert++;
              if (s.reaktiviert) reaktiviert++;
            } else {
              neu++;
            }
            const ak = a.altersklassen;
            if (ak && ak.geaendert > 0) {
              hinweise.push(`Die KM-Altersklasse von ${s.name} wurde in ${ak.geaendert} Meldung(en) angepasst.`);
            }
            if (ak && ak.teamsBetroffen.length > 0) {
              ak.teamsBetroffen.forEach((t) =>
                hinweise.push(`Achtung: ${s.name} passt jetzt nicht mehr zur Mannschaft ${t.name}. Bitte in der Mannschaftsverwaltung prüfen.`)
              );
            }
          } else {
            fehler.push({ zeilenIndex: s.zeilenIndex, name: s.name, grund: a.grund });
          }
        });
        erledigt += block.length;
        setFortschritt(erledigt);
      }
    } catch (err) {
      logError('Import abgebrochen:', err);
      fehler.push({ zeilenIndex: -1, name: 'Import', grund: 'Der Import wurde unerwartet abgebrochen. Bitte prüfe die Mitgliederliste, bevor du es noch einmal versuchst.' });
    } finally {
      setErgebnis({ neu, geaendert, reaktiviert, unveraendert: plan.unveraendert, uebersprungen: plan.uebersprungen, fehler, hinweise });
      setStep('done');
      {
        const teile = [
          neu > 0 ? `${anzahlText(neu, 'Mitglied', 'Mitglieder')} neu angelegt` : '',
          geaendert > 0 ? `${anzahlText(geaendert, 'Mitglied', 'Mitglieder')} geändert` : '',
        ].filter(Boolean).join(', ');
        if (fehler.length === 0) {
          toast(erfolg('Import fertig', teile ? `${teile}.` : 'Es musste nichts geändert werden.'));
        } else {
          toast(fehlerToast(
            fehler.length === 1 && neu + geaendert === 0 ? 'Import nicht durchgeführt' : 'Import mit Fehlern',
            `${teile ? teile + '. ' : ''}${anzahlText(fehler.length, 'Eintrag konnte', 'Einträge konnten')} nicht gespeichert werden.`,
            'Die Gründe stehen im Bericht auf der Seite.'
          ));
        }
      }
      setIsImporting(false);
      logInfo(`Mitcom-Import: ${neu} neu, ${geaendert} geändert, ${plan.uebersprungen.length} übersprungen, ${fehler.length} Fehler`);
    }
  };

  // ---- Anzeige ----
  if (loadingAuth || loadingAppPermissions || loadingClubContext) {
    return <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  if (!user || !permissions.canEdit) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle>Kein Zugriff</CardTitle>
            <CardDescription>
              Den Mitcom-Import dürfen Sportleiter (für ihren eigenen Verein), die KM-Orga und Administratoren benutzen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline"><Link href="/dashboard-auswahl">Zurück</Link></Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sichtbareZeilen = zeilen.filter((z) => filter === 'alle' || z.status === filter);
  const kannStarten = !isImporting && plan.neu.length + plan.aenderungen.length > 0;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <BackButton fallbackHref="/mitglieder" size="sm" />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Mitglieder-Import aus Mitcom
          </CardTitle>
          <CardDescription>
            Lade deine Mitcom-Datei hoch. Du siehst zuerst, was sich ändern würde, und entscheidest selbst,
            was übernommen wird. Es wird nichts geschrieben, bevor du bestätigst.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Vereinsauswahl */}
          <div className="space-y-2">
            <Label htmlFor="import-verein">Für welchen Verein importierst du?</Label>
            {ladeVereine ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Vereine werden geladen…
              </div>
            ) : vereineFehler ? (
              <p className="text-sm text-red-600">{vereineFehler}</p>
            ) : vereinsOptionen.length === 0 ? (
              <p className="text-sm text-red-600">
                Du bist als Sportleiter in keinem Verein eingetragen. Deshalb kannst du hier nichts importieren.
              </p>
            ) : (
              <select
                id="import-verein"
                value={clubId}
                disabled={step !== 'upload' || isParsing}
                onChange={(e) => { setClubId(e.target.value); reset(); }}
                className="max-w-sm w-full h-10 px-3 py-2 text-sm border border-input bg-background text-foreground rounded-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50"
              >
                <option value="">— Verein auswählen —</option>
                {vereinsOptionen.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
          </div>

          {clubErlaubt && (
            <>
              <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-4 flex gap-3">
                <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                <div className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
                  <p className="font-medium">So funktioniert der Import für {clubName}:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-blue-700 dark:text-blue-300">
                    <li>Exportiere deine Mitglieder aus Mitcom als <strong>Excel-Datei (.xls oder .xlsx)</strong>. PDF und CSV gehen nicht.</li>
                    <li>Vorhandene Mitglieder werden an der Verbandsnummer oder an Name und Geburtsjahr erkannt. Wenn das nicht eindeutig ist, wählst du selbst.</li>
                    <li>Wo sich Werte unterscheiden, siehst du „alt → neu“. Abweichungen werden nur übernommen, wenn du sie ankreuzt.</li>
                    <li>Leere Felder dürfen gefüllt werden. Der Import löscht nie einen Wert.</li>
                    <li>Gelöschte Mitglieder werden nur wieder aktiviert, wenn du es ausdrücklich ankreuzt.</li>
                    <li>In Mitcom nicht aktive Mitglieder werden übersprungen.</li>
                  </ul>
                </div>
              </div>

              {leseFehler && (
                <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{leseFehler}</span>
                </div>
              )}

              {/* Schritt 1: Upload */}
              {step === 'upload' && (
                <div
                  className={`border-2 border-dashed rounded-lg p-10 text-center transition-colors cursor-pointer
                    ${isDragging ? 'border-primary bg-primary/5' : 'border-muted-foreground/30 hover:border-primary/50'}`}
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input ref={fileInputRef} type="file" accept=".xls,.xlsx" className="hidden" onChange={handleFileInput} />
                  {isParsing ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-10 w-10 animate-spin text-primary" />
                      <p className="text-muted-foreground">Datei wird gelesen…</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <Upload className="h-10 w-10 text-muted-foreground" />
                      <p className="font-medium">Excel-Datei hier ablegen oder klicken zum Auswählen</p>
                      <p className="text-sm text-muted-foreground">Nur .xls und .xlsx</p>
                    </div>
                  )}
                </div>
              )}

              {/* Schritt 2: Vorschau */}
              {step === 'preview' && (
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(STATUS_TEXT) as ImportStatus[]).filter((s) => anzahl[s] > 0).map((s) => (
                        <Badge key={s} className={`${STATUS_FARBE[s]} border-0`}>{anzahl[s]} {STATUS_TEXT[s].toLowerCase()}</Badge>
                      ))}
                    </div>
                    <Button variant="outline" size="sm" onClick={reset} disabled={isImporting}>Andere Datei</Button>
                  </div>

                  <div className="text-sm text-muted-foreground">
                    Datei: <span className="font-medium">{fileName}</span> · {zeilen.length} Zeilen · Verein: <span className="font-medium">{clubName}</span>
                  </div>

                  {anzahl.fehler > 0 && (
                    <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{anzahl.fehler} Zeile(n) haben einen Fehler und werden nicht importiert. Den Grund siehst du bei der Zeile. Du kannst die Datei in Mitcom oder Excel korrigieren und noch einmal hochladen.</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" disabled={!hatAbweichungen || isImporting} onClick={() => alleAbweichungen(true)}>
                      Alle Abweichungen übernehmen
                    </Button>
                    <Button variant="outline" size="sm" disabled={!hatAbweichungen || isImporting} onClick={() => alleAbweichungen(false)}>
                      Alle Abweichungen überspringen
                    </Button>
                    <div className="ml-auto flex items-center gap-2">
                      <Label htmlFor="import-filter" className="text-sm">Anzeigen:</Label>
                      <select
                        id="import-filter"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value as any)}
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      >
                        <option value="alle">Alle</option>
                        {(Object.keys(STATUS_TEXT) as ImportStatus[]).filter((s) => anzahl[s] > 0).map((s) => (
                          <option key={s} value={s}>{STATUS_TEXT[s]} ({anzahl[s]})</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    „Alle Abweichungen“ betrifft nur Felder, in denen schon ein anderer Wert steht. Wiederaktivieren musst du immer einzeln ankreuzen.
                  </p>

                  <div className="max-h-[32rem] divide-y overflow-y-auto rounded-lg border">
                    {sichtbareZeilen.length === 0 && <p className="p-4 text-sm text-muted-foreground">Keine Zeilen in dieser Ansicht.</p>}
                    {sichtbareZeilen.map((z) => {
                      const d = z.datensatz;
                      const e = entscheidungen[z.index];
                      const ziel = zielFuerZeile(z, e, byId);
                      const aenderungen = aenderungenFuerZeile(z, e, byId);
                      const zielGeloescht = !!ziel && ziel.isActive === false;
                      return (
                        <div key={z.index} className="space-y-2 p-3 text-sm">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{d.vorname} {d.nachname}</span>
                            <Badge className={`${STATUS_FARBE[z.status]} border-0`}>{STATUS_TEXT[z.status]}</Badge>
                            <span className="text-xs text-muted-foreground">Zeile {d.zeile}</span>
                          </div>

                          {z.status === 'neu' && (
                            <p className="text-muted-foreground">
                              Wird neu angelegt: Jg. {d.geburtsjahr ?? '—'} · {geschlechtText(d.geschlecht)}
                              {d.mitgliedsnummer ? ` · Nr. ${mitgliedsnummerAnzeige(d.mitgliedsnummer)}` : ''}
                            </p>
                          )}

                          {(z.status === 'fehler' || z.status === 'uebersprungen') && (
                            <p className={z.status === 'fehler' ? 'text-red-600' : 'text-muted-foreground'}>{z.grund}</p>
                          )}

                          {z.status === 'unveraendert' && <p className="text-muted-foreground">Stimmt mit dem vorhandenen Mitglied überein.</p>}

                          {z.status === 'unklar' && (
                            <div className="space-y-2">
                              <p className="text-orange-700">{z.grund}. Wer ist gemeint?</p>
                              <select
                                aria-label={`Zuordnung für ${d.vorname} ${d.nachname}`}
                                value={e?.auswahlId ?? ''}
                                onChange={(ev) => waehleKandidat(z.index, ev.target.value)}
                                className="h-9 w-full max-w-md rounded-md border border-input bg-background px-2 text-sm"
                              >
                                <option value="">— überspringen —</option>
                                {(z.kandidatenIds ?? []).map((id) => {
                                  const b = byId.get(id);
                                  return b ? <option key={id} value={id}>{mitgliedText(b)}</option> : null;
                                })}
                                <option value={NEU_ANLEGEN}>Als neue Person anlegen</option>
                              </select>
                            </div>
                          )}

                          {z.status === 'war_geloescht' && (
                            <p className="text-purple-700">
                              Dieses Mitglied wurde früher gelöscht. Es wird nur wieder aktiviert, wenn du das ankreuzt.
                              Es kommt dabei nicht automatisch in frühere Mannschaften zurück.
                            </p>
                          )}

                          {ziel && zielGeloescht && z.status === 'unklar' && (
                            <p className="text-purple-700">Dieses Mitglied wurde früher gelöscht.</p>
                          )}

                          {zielGeloescht && (
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={!!e?.reaktivieren}
                                onChange={(ev) => aendereEntscheidung(z.index, { reaktivieren: ev.target.checked })}
                              />
                              <span>Wieder aktivieren</span>
                            </label>
                          )}

                          {ziel && aenderungen.length > 0 && (
                            <ul className="space-y-1">
                              {aenderungen.map((a) => (
                                <li key={a.feld}>
                                  <label className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={istFeldUebernommen(a, e)}
                                      disabled={zielGeloescht && !e?.reaktivieren}
                                      onChange={(ev) => setzeFeld(z.index, a.feld, ev.target.checked)}
                                    />
                                    <span className="font-medium">{a.label}:</span>
                                    <span className="text-muted-foreground">{a.alt || '(leer)'}</span>
                                    <span>→</span>
                                    <span>{a.neu}</span>
                                    <span className="text-xs text-muted-foreground">
                                      {a.art === 'fuellen' ? '(leeres Feld füllen)' : '(weicht ab, übernehmen?)'}
                                    </span>
                                  </label>
                                </li>
                              ))}
                            </ul>
                          )}
                          {ziel && aenderungen.length === 0 && z.status !== 'unveraendert' && z.status !== 'war_geloescht' && (
                            <p className="text-muted-foreground">Keine Unterschiede zu diesem Mitglied.</p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
                    {isImporting && (
                      <span className="text-sm text-muted-foreground">
                        {fortschritt} von {plan.neu.length + plan.aenderungen.length} geschrieben…
                      </span>
                    )}
                    <Button variant="outline" onClick={reset} disabled={isImporting}>Abbrechen</Button>
                    <Button onClick={() => setConfirmOpen(true)} disabled={!kannStarten}>
                      {isImporting ? (
                        <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Schreibe…</>
                      ) : (
                        <><Users className="h-4 w-4 mr-2" />Auswahl übernehmen ({plan.neu.length} neu, {plan.aenderungen.length} Änderungen)</>
                      )}
                    </Button>
                  </div>

                  <ConfirmDialog
                    open={confirmOpen}
                    onOpenChange={setConfirmOpen}
                    onConfirm={runImport}
                    title="Auswahl jetzt übernehmen?"
                    description={
                      `Für ${clubName}: ${plan.neu.length} Mitglieder werden neu angelegt, ` +
                      `${plan.aenderungen.length} Mitglieder werden geändert (${anzahlFelder} Felder)` +
                      `${anzahlReaktiviert > 0 ? `, ${anzahlReaktiviert} davon werden wieder aktiviert` : ''}. ` +
                      `${plan.uebersprungen.length} werden übersprungen, ${plan.unveraendert} sind unverändert, ${plan.fehler.length} haben einen Fehler.`
                    }
                    confirmText="Ja, übernehmen"
                    cancelText="Zurück"
                  />
                </div>
              )}

              {/* Schritt 3: Ergebnis */}
              {step === 'done' && ergebnis && (
                <div className="space-y-4">
                  <div className={`flex items-center gap-3 rounded-lg border p-4 ${ergebnis.fehler.length === 0 ? 'border-green-200 bg-green-50' : 'border-amber-300 bg-amber-50'}`}>
                    {ergebnis.fehler.length === 0
                      ? <CheckCircle2 className="h-6 w-6 shrink-0 text-green-600" />
                      : <AlertCircle className="h-6 w-6 shrink-0 text-amber-600" />}
                    <div>
                      <p className="font-medium">
                        {ergebnis.fehler.length === 0 ? 'Import abgeschlossen' : 'Import mit Fehlern beendet'} für {clubName}
                      </p>
                      <p className="text-sm">
                        {ergebnis.neu} neu · {ergebnis.geaendert} geändert
                        {ergebnis.reaktiviert > 0 ? ` (davon ${ergebnis.reaktiviert} wieder aktiviert)` : ''} ·{' '}
                        {ergebnis.uebersprungen.length} übersprungen · {ergebnis.unveraendert} unverändert · {ergebnis.fehler.length} Fehler
                      </p>
                    </div>
                  </div>

                  {ergebnis.fehler.length > 0 && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                      <p className="flex items-center gap-2 font-medium text-red-700">
                        <AlertCircle className="h-4 w-4" /> Diese Mitglieder konnten nicht importiert werden:
                      </p>
                      <ul className="mt-1 list-inside list-disc text-sm text-red-700">
                        {ergebnis.fehler.map((f, i) => <li key={i}><strong>{f.name}:</strong> {f.grund}</li>)}
                      </ul>
                    </div>
                  )}

                  {ergebnis.hinweise.length > 0 && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
                      <p className="font-medium text-amber-800">Hinweise zur Kreismeisterschaft:</p>
                      <ul className="mt-1 list-inside list-disc text-sm text-amber-800">
                        {ergebnis.hinweise.map((h, i) => <li key={i}>{h}</li>)}
                      </ul>
                    </div>
                  )}

                  {ergebnis.uebersprungen.length > 0 && (
                    <details className="rounded-lg border p-3 text-sm">
                      <summary className="cursor-pointer font-medium">{ergebnis.uebersprungen.length} übersprungen (Gründe anzeigen)</summary>
                      <ul className="mt-2 list-inside list-disc text-muted-foreground">
                        {ergebnis.uebersprungen.map((u, i) => <li key={i}><strong>{u.name}:</strong> {u.grund}</li>)}
                      </ul>
                    </details>
                  )}

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Button variant="outline" onClick={reset}>Neuen Import starten</Button>
                    <Button asChild variant="outline"><Link href="/mitglieder">Zur Mitgliederliste</Link></Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
