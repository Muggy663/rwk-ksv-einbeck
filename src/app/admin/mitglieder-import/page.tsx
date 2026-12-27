// /app/admin/mitglieder-import/page.tsx
"use client";
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { logError, logInfo } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BackButton } from '@/components/ui/back-button';
import { Label } from '@/components/ui/label';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, Info, Loader2, Users, Building } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase/config';
import { collection, doc, getDocFromServer, writeBatch, query, where } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { AdminLadeFehler, ladeFehlerText } from '../_components/admin-lade-fehler';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { inBloecke } from '@/lib/utils/batch-chunks';
import { buildShooterIndex, matchMember } from '@/lib/utils/mitglieder-import-match';
import { falscheVereinsdatei } from '@/lib/members/import-vergleich';
import type { Club } from '@/types/rwk';
import * as XLSX from 'xlsx';

import { erfolg, fehler, grundAus, anzahlText } from '@/lib/ui/rueckmeldung';
function excelDateToYear(value: number | string | null | undefined): number | null {
  if (!value) return null;
  if (typeof value === 'number' && value > 10000) {
    const date = new Date(Math.round((value - 25569) * 86400 * 1000));
    const year = date.getUTCFullYear();
    if (year > 1920 && year < 2020) return year;
  }
  if (typeof value === 'string') {
    const match = value.match(/(\d{4})/);
    if (match) {
      const year = parseInt(match[1]);
      if (year > 1920 && year < 2020) return year;
    }
  }
  return null;
}

function normalizeGender(geschlecht: string | null | undefined): 'male' | 'female' | 'unknown' {
  if (!geschlecht) return 'unknown';
  const g = geschlecht.toLowerCase().trim();
  if (g === 'männlich' || g === 'm' || g === 'male' || g === 'herr') return 'male';
  if (g === 'weiblich' || g === 'w' || g === 'female' || g === 'frau') return 'female';
  return 'unknown';
}

interface ParsedMember {
  nachname: string;
  vorname: string;
  verbandsnummer: string; // gespeicherte Mitgliedsnummer (Nummer im eigenen Verein)
  erstvereinNr?: string; // Verbandsnummer vom Erstverein, nur bei Doppelmitgliedern
  geburtsjahr: number | null;
  geschlecht: 'male' | 'female' | 'unknown';
  status: string;
  email: string;
  telefon: string;
  matchedShooterId?: string;
  matchType?: 'mitgliedsnummer' | 'name' | 'unklar' | 'neu';
  action?: 'update' | 'create' | 'skip';
  skipReason?: string;
}

interface ImportResult {
  updated: number;
  created: number;
  skipped: number;
  /** Fehler je Mitglied: "Name: Meldung" */
  errors: string[];
}

// Geplante Schreibaktion je Mitglied (Dokument-ID vorab bestimmt, damit Wiederholungen keine Duplikate erzeugen)
interface PlannedWrite {
  member: ParsedMember;
  kind: 'update' | 'create';
  ref: ReturnType<typeof doc>;
  data: Record<string, any>;
}

export default function AdminMitgliederImportPage() {
  const { toast } = useToast();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [selectedClubId, setSelectedClubId] = useState<string>('');
  const [loadingClubs, setLoadingClubs] = useState(true);
  const [clubLoadError, setClubLoadError] = useState<string | null>(null);
  const [clubsReloadKey, setClubsReloadKey] = useState(0);
  // Fehler beim Laden der bestehenden Daten vom Server: Import ist dann gesperrt
  const [datenLadeFehler, setDatenLadeFehler] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const lastFileRef = useRef<File | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedMembers, setParsedMembers] = useState<ParsedMember[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [step, setStep] = useState<'upload' | 'preview' | 'done'>('upload');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fetchClubs = async () => {
      setLoadingClubs(true);
      setClubLoadError(null);
      try {
        // Sortiert wird clientseitig (kein Fallback, der Fehler verschleiern könnte)
        const snap = await getDocsRobust(collection(db, 'clubs'));
        const loaded = snap.docs
          .map(d => ({ id: d.id, ...d.data() } as Club))
          .filter(c => c.id && c.name)
          .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de'));
        setClubs(loaded);
        logInfo(`Clubs geladen: ${loaded.length}`);
        if (loaded.length === 0) {
          setClubLoadError(`Keine Vereine gefunden (${snap.docs.length} Dokumente in Collection)`);
        }
      } catch (err) {
        logError('Clubs laden fehlgeschlagen:', err);
        setClubLoadError(ladeFehlerText(err));
        toast({ title: 'Fehler', description: 'Vereine konnten nicht geladen werden.', variant: 'destructive' });
      } finally {
        setLoadingClubs(false);
      }
    };
    fetchClubs();
  }, [toast, clubsReloadKey]);

  const parseExcel = useCallback(async (file: File) => {
    if (!selectedClubId) {
      toast({ title: 'Verein auswählen', description: 'Bitte zuerst einen Verein auswählen.', variant: 'destructive' });
      return;
    }
    lastFileRef.current = file;
    setIsParsing(true);
    setImportResult(null);
    setDatenLadeFehler(null);
    try {
      // Bestehende Daten vom SERVER laden; bei Fehler ist der Import gesperrt (kein Abgleich gegen leeren Cache)
      let clubSnap;
      let shootersSnap;
      try {
        clubSnap = await getDocFromServer(doc(db, 'clubs', selectedClubId));
        shootersSnap = await getDocsRobust(
          query(collection(db, 'shooters'), where('clubId', '==', selectedClubId))
        );
      } catch (loadErr) {
        logError('Import: Serverdaten konnten nicht geladen werden:', loadErr);
        setDatenLadeFehler(ladeFehlerText(loadErr));
        toast(fehler('Vereinsdaten nicht geladen', grundAus(loadErr), 'Der Import ist gesperrt. Bitte versuche es noch einmal.'));
        return;
      }
      // Vereinsnummer des gewählten Vereins (z.B. "08-017")
      const clubNumber: string = clubSnap.exists() ? (clubSnap.data().clubNumber || '') : '';
      // Vereinsnummer extrahieren: "08-017" → "017"
      const vereinsnummer = clubNumber ? clubNumber.split('-')[1] || '' : '';
      if (!vereinsnummer) {
        toast({
          title: 'Hinweis: Keine Vereinsnummer hinterlegt',
          description: 'Für diesen Verein ist keine Vereinsnummer (08-XXX) gepflegt. Die Prüfung auf Mitglieder anderer Vereine ist deaktiviert. Bitte unter Admin → Vereine die Vereinsnummer nachtragen.',
          variant: 'destructive'
        });
      }
      logInfo(`Vereinsnummer für Import: ${clubNumber} → "${vereinsnummer}"`);

      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

      if (rows.length < 2) {
        toast({ title: 'Fehler', description: 'Die Datei enthält keine Daten.', variant: 'destructive' });
        setIsParsing(false);
        return;
      }

      const headerRow = rows[0] as string[];
      const colIndex = (name: string) => headerRow.findIndex(h => h && h.toString().toLowerCase().includes(name.toLowerCase()));

      const idxNachname = colIndex('Nachname');
      const idxVorname = colIndex('Vorname');
      const idxVerbandsnummer = colIndex('Verbandsnummer');
      // Vereins-Mitgliedsnummer: genau diese Spalte (nicht "DSA-Mitglied-Nr.")
      const idxMitgliedsnummer = headerRow.findIndex(h => h !== null && h !== undefined && String(h).trim().toLowerCase() === 'mitgliedsnummer');
      const idxGeburtsdatum = colIndex('Geburtsdatum');
      const idxGeschlecht = colIndex('Geschlecht');
      const idxStatus = colIndex('Status');
      const idxEmailPrivat = colIndex('E-Mail Privat');
      const idxTelefonPrivat = colIndex('Telefon Privat');

      if (idxNachname === -1 || idxVorname === -1) {
        toast({
          title: 'Ungültiges Format',
          description: 'Spalten "Nachname" und "Vorname" nicht gefunden. Bitte nur die Mitcom-Excel verwenden.',
          variant: 'destructive'
        });
        setIsParsing(false);
        return;
      }

      // Index der bestehenden Schützen (Verbandsnummer, Name mit Geburtsjahr)
      const shooterIndex = buildShooterIndex(shootersSnap.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          firstName: data.firstName,
          lastName: data.lastName,
          mitgliedsnummer: data.mitgliedsnummer ? String(data.mitgliedsnummer) : undefined,
          birthYear: typeof data.birthYear === 'number' ? data.birthYear : (data.birthYear ? Number(data.birthYear) : null),
        };
      }));

      const members: ParsedMember[] = [];

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;

        const nachname = (row[idxNachname] || '').toString().trim();
        const vorname = (row[idxVorname] || '').toString().trim();
        if (!nachname || !vorname || nachname === 'Nachname') continue;

        const verbandsnummer = idxVerbandsnummer >= 0 ? (row[idxVerbandsnummer] || '').toString().trim() : '';
        // Führende 0 entfernen — KM-Seite erwartet Format ohne führende 0 (z.B. "80170131" statt "080170131")
        const verbandOhneNull = verbandsnummer.startsWith('0') ? verbandsnummer.slice(1) : verbandsnummer;
        // Doppelmitglieder: Verbandsnummer stammt vom Erstverein, "Mitgliedsnummer" ist die Nummer im eigenen Verein
        const eigeneNr = idxMitgliedsnummer >= 0 ? String(row[idxMitgliedsnummer] ?? '').trim() : '';
        const mitgliedsnummer = (eigeneNr.startsWith('0') ? eigeneNr.slice(1) : eigeneNr) || verbandOhneNull;
        const geburtsjahr = idxGeburtsdatum >= 0 ? excelDateToYear(row[idxGeburtsdatum]) : null;
        const geschlecht = normalizeGender(idxGeschlecht >= 0 ? row[idxGeschlecht] : null);
        const status = idxStatus >= 0 ? (row[idxStatus] || '').toString().trim() : 'Aktiv';
        const email = idxEmailPrivat >= 0 ? (row[idxEmailPrivat] || '').toString().trim() : '';
        const telefon = idxTelefonPrivat >= 0 ? (row[idxTelefonPrivat] || '').toString().trim() : '';

        // Fremde Vereinsnummer = Doppelmitglied (Nummer vom Erstverein), wird normal importiert.
        // Ob die Datei zum Verein passt, prüft falscheVereinsdatei() unten für die ganze Datei.

        const match = matchMember({ vorname, nachname, mitgliedsnummer, geburtsjahr, weitereNummern: [verbandOhneNull] }, shooterIndex);
        const matchedShooterId = match.matchedShooterId;
        const matchType: ParsedMember['matchType'] = match.matchType;

        let action: ParsedMember['action'] = 'create';
        let skipReason: string | undefined;

        if (status.toLowerCase() !== 'aktiv') {
          action = 'skip';
          skipReason = 'Inaktiv';
        } else if (match.matchType === 'unklar') {
          // Unklare Treffer werden weder überschrieben noch neu angelegt (sonst Duplikat)
          action = 'skip';
          skipReason = `Unklar: ${match.hinweis}. Bitte manuell prüfen`;
        } else if (matchedShooterId) {
          action = 'update';
        } else {
          action = 'create';
        }

        members.push({
          nachname, vorname, verbandsnummer: mitgliedsnummer, geburtsjahr, geschlecht,
          ...(verbandOhneNull && verbandOhneNull !== mitgliedsnummer ? { erstvereinNr: verbandOhneNull } : {}),
          status, email, telefon,
          matchedShooterId, matchType, action, skipReason
        });
      }

      const falscheDatei = falscheVereinsdatei(members.map(m => m.verbandsnummer || ''), vereinsnummer);
      if (falscheDatei) {
        toast({ title: 'Falsche Vereinsliste', description: falscheDatei, variant: 'destructive' });
        return;
      }
      setParsedMembers(members);
      setStep('preview');
    } catch (err) {
      logError('Excel-Parse-Fehler:', err);
      toast(fehler('Datei nicht gelesen', grundAus(err), 'Bitte nimm die originale Mitcom-Excel.'));
    } finally {
      setIsParsing(false);
    }
  }, [selectedClubId, toast]);

  const handleFile = useCallback((file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['xls', 'xlsx'].includes(ext || '')) {
      toast({
        title: 'Falsches Dateiformat',
        description: 'Nur Excel-Dateien (.xls oder .xlsx) werden unterstützt. Kein PDF, kein CSV.',
        variant: 'destructive'
      });
      return;
    }
    setFileName(file.name);
    parseExcel(file);
  }, [parseExcel, toast]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const runImport = async () => {
    if (!selectedClubId || datenLadeFehler) return;
    setIsImporting(true);
    setConfirmOpen(false);
    const result: ImportResult = { updated: 0, created: 0, skipped: 0, errors: [] };

    try {
      // 1. Schreibaktionen planen; Dokument-IDs vorab bestimmen (idempotent)
      const geplant: PlannedWrite[] = [];
      for (const member of parsedMembers) {
        if (member.action === 'skip') {
          result.skipped++;
          continue;
        }

        if (member.action === 'update' && member.matchedShooterId) {
          const updatePayload: Record<string, any> = { updatedAt: new Date(), source: 'mitcom_import_admin' };
          if (member.geschlecht !== 'unknown') updatePayload.gender = member.geschlecht;
          if (member.geburtsjahr) updatePayload.birthYear = member.geburtsjahr;
          if (member.verbandsnummer) updatePayload.mitgliedsnummer = member.verbandsnummer;
          if (member.erstvereinNr) updatePayload.verbandsnummer = member.erstvereinNr;
          if (member.email) updatePayload.email = member.email;
          if (member.telefon) updatePayload.telefon = member.telefon; // einheitliches Feld (wie API)
          updatePayload.firstName = member.vorname;
          updatePayload.lastName = member.nachname;
          updatePayload.name = `${member.vorname} ${member.nachname}`;
          geplant.push({ member, kind: 'update', ref: doc(db, 'shooters', member.matchedShooterId), data: updatePayload });
        } else if (member.action === 'create') {
          const shooterData: Record<string, any> = {
            firstName: member.vorname,
            lastName: member.nachname,
            name: `${member.vorname} ${member.nachname}`,
            clubId: selectedClubId,
            isActive: true,
            gender: member.geschlecht !== 'unknown' ? member.geschlecht : 'unknown',
            teamIds: [],
            createdAt: new Date(),
            importedAt: new Date(),
            source: 'mitcom_import_admin',
          };
          if (member.geburtsjahr) shooterData.birthYear = member.geburtsjahr;
          if (member.verbandsnummer) shooterData.mitgliedsnummer = member.verbandsnummer;
          if (member.erstvereinNr) shooterData.verbandsnummer = member.erstvereinNr;
          if (member.email) shooterData.email = member.email;
          if (member.telefon) shooterData.telefon = member.telefon;
          // Mit Verbandsnummer: feste ID (Wiederholung überschreibt dasselbe Dokument statt ein Duplikat anzulegen)
          const ref = member.verbandsnummer
            ? doc(db, 'shooters', `mitcom_${selectedClubId}_${member.verbandsnummer}`)
            : doc(collection(db, 'shooters'));
          geplant.push({ member, kind: 'create', ref, data: shooterData });
        }
      }

      const schreibe = (batch: ReturnType<typeof writeBatch>, w: PlannedWrite) => {
        if (w.kind === 'update') batch.update(w.ref, w.data);
        else batch.set(w.ref, w.data, { merge: true });
      };
      const zaehle = (w: PlannedWrite) => { if (w.kind === 'update') result.updated++; else result.created++; };

      // 2. In Blöcken zu 400 schreiben; schlägt ein Block fehl, wird jeder Datensatz einzeln wiederholt,
      //    damit der Fehler dem betroffenen Mitglied zugeordnet werden kann
      for (const block of inBloecke(geplant)) {
        try {
          const batch = writeBatch(db);
          block.forEach(w => schreibe(batch, w));
          await batch.commit();
          block.forEach(zaehle);
        } catch (blockErr) {
          logError('Import-Block fehlgeschlagen, Einzelschreibung:', blockErr);
          for (const w of block) {
            try {
              const einzel = writeBatch(db);
              schreibe(einzel, w);
              await einzel.commit();
              zaehle(w);
            } catch (err) {
              logError(`Import-Fehler ${w.member.vorname} ${w.member.nachname}:`, err);
              result.errors.push(`${w.member.vorname} ${w.member.nachname}: ${err instanceof Error ? err.message : String(err)}`);
            }
          }
        }
      }
    } catch (err) {
      logError('Import abgebrochen:', err);
      result.errors.push(`Import abgebrochen: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setImportResult(result);
      if (result.errors.length > 0) {
        toast(fehler('Import nicht vollständig', `${anzahlText(result.updated + result.created, 'Mitglied', 'Mitglieder')} gespeichert (${result.created} neu, ${result.updated} aktualisiert), ${anzahlText(result.errors.length, 'Fehler', 'Fehler')}.`, 'Details stehen unten im Ergebnis.'));
      } else {
        toast(erfolg('Import fertig', `${anzahlText(result.created, 'Mitglied', 'Mitglieder')} neu angelegt, ${result.updated} aktualisiert, ${result.skipped} übersprungen.`));
      }
      // Ergebnis immer anzeigen. Eine Wiederholung erfolgt über "Neuen Import starten" (gleicht neu gegen den Server ab, keine Duplikate)
      setStep('done');
      setIsImporting(false);
    }
    logInfo(`Admin Mitcom-Import: ${result.updated} aktualisiert, ${result.created} neu, ${result.skipped} übersprungen, ${result.errors.length} Fehler`);
  };
  const reset = () => {
    setStep('upload');
    setFileName(null);
    setParsedMembers([]);
    setImportResult(null);
    setDatenLadeFehler(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const toUpdate = parsedMembers.filter(m => m.action === 'update').length;
  const toCreate = parsedMembers.filter(m => m.action === 'create').length;
  const toSkip = parsedMembers.filter(m => m.action === 'skip').length;
  const toUnclear = parsedMembers.filter(m => m.matchType === 'unklar' && m.action === 'skip').length;
  const selectedClubName = clubs.find(c => c.id === selectedClubId)?.name || '';

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <BackButton fallbackHref="/admin/shooters" />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Mitglieder-Import aus Mitcom (Admin)
          </CardTitle>
          <CardDescription>
            Importiere Mitglieder für einen beliebigen Verein aus der Mitcom-Excel.
            Nützlich wenn ein Verein Hilfe beim Import benötigt.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">

          {/* Vereinsauswahl */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Building className="h-4 w-4" /> Verein auswählen
            </Label>
            {loadingClubs ? (
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Loader2 className="h-4 w-4 animate-spin" /> Vereine werden geladen...
              </div>
            ) : clubLoadError ? (
              <AdminLadeFehler titel="Vereine konnten nicht geladen werden" meldung={clubLoadError} onRetry={() => setClubsReloadKey(k => k + 1)} />
            ) : (
              <select
                value={selectedClubId}
                onChange={(e) => { setSelectedClubId(e.target.value); reset(); }}
                className="max-w-sm w-full h-10 px-3 py-2 text-sm border border-input bg-background text-foreground rounded-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              >
                <option value="">— Verein auswählen —</option>
                {clubs.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
          </div>

          {selectedClubId && (
            <>
              {/* Hinweis-Box */}
              <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-4 flex gap-3">
                <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                <div className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
                  <p className="font-medium">Import für: <span className="text-primary">{selectedClubName}</span></p>
                  <ul className="list-disc list-inside space-y-0.5 text-blue-700 dark:text-blue-300">
                    <li>Nur <strong>Excel-Dateien (.xls oder .xlsx)</strong> — kein PDF, kein CSV</li>
                    <li>Matching per Verbandsnummer (bevorzugt) oder Name + Geburtsjahr; alles andere gilt als unklar und wird nicht überschrieben</li>
                    <li>Bestehende Schützen werden nur ergänzt, nicht überschrieben</li>
                    <li>Inaktive Mitglieder werden übersprungen</li>
                  </ul>
                </div>
              </div>

              {datenLadeFehler && (
                <AdminLadeFehler
                  titel="Bestehende Schützen konnten nicht vom Server geladen werden"
                  meldung={datenLadeFehler}
                  onRetry={() => { if (lastFileRef.current) parseExcel(lastFileRef.current); }}
                />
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
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xls,.xlsx"
                    className="hidden"
                    onChange={handleFileInput}
                  />
                  {isParsing ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-10 w-10 animate-spin text-primary" />
                      <p className="text-muted-foreground">Datei wird analysiert...</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <Upload className="h-10 w-10 text-muted-foreground" />
                      <p className="font-medium">Excel-Datei hier ablegen oder klicken zum Auswählen</p>
                      <p className="text-sm text-muted-foreground">Nur .xls und .xlsx — kein PDF, kein CSV</p>
                    </div>
                  )}
                </div>
              )}

              {/* Schritt 2: Vorschau */}
              {step === 'preview' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex gap-3 flex-wrap">
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                        {toUpdate} werden aktualisiert
                      </Badge>
                      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                        {toCreate} werden neu angelegt
                      </Badge>
                      <Badge variant="outline" className="bg-gray-50 text-gray-600 border-gray-200">
                        {toSkip - toUnclear} übersprungen (inaktiv/unklar)
                      </Badge>
                      {toUnclear > 0 && (
                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                          {toUnclear} unklar (nicht überschrieben)
                        </Badge>
                      )}
                    </div>
                    <Button variant="outline" size="sm" onClick={reset}>Andere Datei</Button>
                  </div>

                  <div className="text-sm text-muted-foreground">
                    Datei: <span className="font-medium">{fileName}</span> · {parsedMembers.length} Mitglieder · Verein: <span className="font-medium">{selectedClubName}</span>
                  </div>

                  <div className="border rounded-lg overflow-hidden">
                    <div className="max-h-96 overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Verbandsnr.</TableHead>
                            <TableHead>Geburtsjahr</TableHead>
                            <TableHead>Geschlecht</TableHead>
                            <TableHead>Aktion</TableHead>
                            <TableHead>Matching</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {parsedMembers.map((m, i) => (
                            <TableRow key={i} className={m.action === 'skip' ? 'opacity-40' : ''}>
                              <TableCell className="font-medium">{m.vorname} {m.nachname}</TableCell>
                              <TableCell className="text-muted-foreground text-xs">{m.verbandsnummer || '—'}</TableCell>
                              <TableCell>{m.geburtsjahr || '—'}</TableCell>
                              <TableCell>
                                {m.geschlecht === 'male' ? (
                                  <Badge className="bg-blue-100 text-blue-700 border-0">M</Badge>
                                ) : m.geschlecht === 'female' ? (
                                  <Badge className="bg-pink-100 text-pink-700 border-0">W</Badge>
                                ) : (
                                  <Badge className="bg-yellow-100 text-yellow-700 border-0">?</Badge>
                                )}
                              </TableCell>
                              <TableCell>
                                {m.action === 'update' && <Badge className="bg-green-100 text-green-700 border-0">Aktualisieren</Badge>}
                                {m.action === 'create' && <Badge className="bg-blue-100 text-blue-700 border-0">Neu anlegen</Badge>}
                                {m.action === 'skip' && <Badge variant="outline" className="text-gray-500">Überspringen</Badge>}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {m.matchType === 'mitgliedsnummer' && '✓ Verbandsnr.'}
                                {m.matchType === 'name' && '✓ Name + Geburtsjahr'}
                                {m.matchType === 'unklar' && '? Unklar '}
                                {m.matchType === 'neu' && '— Neu'}
                                {m.skipReason && m.skipReason}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  <div className="flex gap-3 justify-end">
                    <Button variant="outline" onClick={reset} disabled={isImporting}>Abbrechen</Button>
                    <Button onClick={() => setConfirmOpen(true)} disabled={isImporting || !!datenLadeFehler || (toUpdate + toCreate === 0)}>
                      {isImporting ? (
                        <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Importiere...</>
                      ) : (
                        <><Users className="h-4 w-4 mr-2" />Import starten ({toUpdate + toCreate} Einträge)</>
                      )}
                    </Button>
                  </div>
                </div>
              )}

              <ConfirmDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                onConfirm={runImport}
                title="Import starten?"
                description={`Für ${selectedClubName}: ${toUpdate} Schützen werden aktualisiert, ${toCreate} neu angelegt. ${toSkip} werden übersprungen${toUnclear > 0 ? ` (davon ${toUnclear} unklar)` : ''}.`}
                confirmText="Import starten"
              />

              {/* Schritt 3: Ergebnis */}
              {step === 'done' && importResult && (
                <div className="space-y-4">
                  <div className={`flex items-center gap-3 p-4 border rounded-lg ${importResult.errors.length === 0 ? 'bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800' : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300'}`}>
                    {importResult.errors.length === 0
                      ? <CheckCircle2 className="h-6 w-6 text-green-600 shrink-0" />
                      : <AlertCircle className="h-6 w-6 text-amber-600 shrink-0" />}
                    <div>
                      <p className="font-medium text-green-800 dark:text-green-200">
                        {importResult.errors.length === 0 ? 'Import abgeschlossen' : 'Import mit Fehlern beendet'} für {selectedClubName}
                      </p>
                      <p className="text-sm text-green-700 dark:text-green-300">
                        {importResult.updated} aktualisiert · {importResult.created} neu angelegt · {importResult.skipped} übersprungen
                      </p>
                    </div>
                  </div>

                  {importResult.errors.length > 0 && (
                    <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 rounded-lg">
                      <p className="font-medium text-red-700 flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" /> {importResult.errors.length} Fehler
                      </p>
                      <ul className="text-sm text-red-600 mt-1 list-disc list-inside">
                        {importResult.errors.map((e, i) => <li key={i}>{e}</li>)}
                      </ul>
                    </div>
                  )}

                  <div className="flex gap-3">
                    <Button variant="outline" onClick={reset}>Neuen Import starten</Button>
                    <Button variant="outline" onClick={() => window.location.href = '/admin/shooters'}>
                      Zu Schützen
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          {!selectedClubId && !loadingClubs && (
            <div className="text-center py-8 text-muted-foreground">
              <Building className="h-10 w-10 mx-auto mb-2 opacity-30" />
              <p>Bitte zuerst einen Verein auswählen</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
