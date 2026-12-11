"use client";

import { useEffect, useRef, useState } from "react";
import { logError } from '@/lib/utils/secure-logger';
import { ArrowLeft, Download, Upload, FileText, Database, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SchießnachweisService } from "@/lib/services/schiessnachweis-service";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { format } from "date-fns";
import { shareOrDownloadBlob } from '@/lib/utils/share-or-download';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { AnmeldungErforderlich } from '@/components/schiessnachweis/AnmeldungErforderlich';

type ImportErgebnis = { neu: number; doppelt: number; fehlerhaft: string[] };

async function dateiAlsText(datei: File): Promise<string> {
  const buffer = await datei.arrayBuffer();
  let text: string;
  try {
    // fatal: ungültiges UTF-8 wirft, statt still Ersatzzeichen einzusetzen (ein echtes "�" in der Datei bleibt erhalten)
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    // Excel speichert CSV unter Windows oft als Windows-1252
    text = new TextDecoder('windows-1252').decode(buffer);
  }
  return text.replace(/^\uFEFF/, '');
}

export default function DatensicherungPage() {
  const { toast } = useToast();
  const [angemeldet, setAngemeldet] = useState<boolean | null>(null);
  const [exportLaeuft, setExportLaeuft] = useState<'csv' | 'json' | null>(null);
  const [importLaeuft, setImportLaeuft] = useState(false);
  const [importErgebnis, setImportErgebnis] = useState<ImportErgebnis | null>(null);
  const [importFehler, setImportFehler] = useState<string | null>(null);
  const dateiRef = useRef<HTMLInputElement>(null);
  const beschaeftigt = exportLaeuft !== null || importLaeuft;

  useEffect(() => {
    let abmelden: (() => void) | undefined;
    let aktiv = true;
    (async () => {
      try {
        const { auth } = await import('@/lib/firebase/config');
        abmelden = auth.onAuthStateChanged((u) => { if (aktiv) setAngemeldet(!!u); });
      } catch {
        if (aktiv) setAngemeldet(false);
      }
    })();
    return () => { aktiv = false; abmelden?.(); };
  }, []);

  const exportieren = async (art: 'csv' | 'json') => {
    if (beschaeftigt) return;
    setExportLaeuft(art);
    try {
      const inhalt = art === 'csv'
        ? await SchießnachweisService.exportToCSV()
        : await SchießnachweisService.exportData();

      if (!inhalt) {
        toast({ title: "Keine Einträge zum Exportieren", description: "Lege zuerst einen Eintrag an.", variant: "destructive" });
        return;
      }

      const mime = art === 'csv' ? 'text/csv' : 'application/json';
      const blob = new Blob([inhalt], { type: `${mime};charset=utf-8;` });
      const dateiname = art === 'csv'
        ? `schiessnachweis_${format(new Date(), 'yyyy-MM-dd')}.csv`
        : `schiessnachweis_sicherung_${format(new Date(), 'yyyy-MM-dd')}.json`;
      const ergebnis = await shareOrDownloadBlob(blob, dateiname, mime);

      toast({
        title: "Export erfolgreich",
        description: ergebnis === 'shared'
          ? "Die Datei wurde zum Teilen/Speichern bereitgestellt."
          : "Die Datei wurde heruntergeladen.",
      });
    } catch (error) {
      logError('Export fehlgeschlagen:', error);
      toast({
        title: "Export fehlgeschlagen",
        description: `Die Einträge konnten nicht geladen werden. ${(error as any)?.code === 'auth-timeout' && error instanceof Error ? error.message : behandleLadefehler(error)} Es wurde nichts exportiert.`,
        variant: "destructive"
      });
    } finally {
      setExportLaeuft(null);
    }
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const eingabe = event.target;
    const datei = eingabe.files?.[0];
    if (!datei || beschaeftigt) return;

    setImportErgebnis(null);
    setImportFehler(null);

    if (/\.(xlsx|xls)$/i.test(datei.name)) {
      setImportFehler("Bitte in Excel als CSV (Trennzeichen Semikolon) speichern und diese Datei auswählen.");
      eingabe.value = '';
      return;
    }

    setImportLaeuft(true);
    try {
      const text = await dateiAlsText(datei);
      const ergebnis = await SchießnachweisService.importData(text);
      setImportErgebnis(ergebnis);
      toast({
        title: ergebnis.neu > 0 ? "Import abgeschlossen" : "Import abgeschlossen, nichts Neues",
        description: `${ergebnis.neu} übernommen, ${ergebnis.doppelt} doppelt übersprungen, ${ergebnis.fehlerhaft.length} fehlerhaft.`,
      });
    } catch (error) {
      logError('Import fehlgeschlagen:', error);
      setImportFehler(error instanceof Error ? error.message : "Der Import ist fehlgeschlagen.");
    } finally {
      setImportLaeuft(false);
      eingabe.value = '';
    }
  };

  if (angemeldet === null) {
    return <div className="container mx-auto p-4 py-12 text-center">Lade...</div>;
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-4xl">
      <div className="mb-6">
        <Button asChild variant="ghost" className="mb-4 h-11">
          <Link href="/schiessnachweis">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Zurück zum Schießnachweis
          </Link>
        </Button>

        <div className="flex items-center gap-3 mb-2">
          <Database className="h-8 w-8 text-blue-600" />
          <h1 className="text-2xl font-bold">Datensicherung & Export</h1>
        </div>
        <p className="text-muted-foreground">
          Sichere deine Daten regelmäßig und exportiere deine Nachweise.
        </p>
      </div>

      {!angemeldet ? (
        <AnmeldungErforderlich
          zielPfad="/schiessnachweis/datensicherung"
          text="Melde dich an, um deine Einträge zu sichern, zu exportieren oder zu importieren."
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Download className="h-5 w-5" />
                Export
              </CardTitle>
              <CardDescription>
                Die vollständige Sicherung (JSON) enthält alle Details und eignet sich als Backup.
                Die CSV-Datei ist zum Ansehen in Excel gedacht.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Button
                  onClick={() => exportieren('json')}
                  disabled={beschaeftigt}
                  className="flex items-center justify-center gap-2 h-12 text-base"
                >
                  {exportLaeuft === 'json' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
                  {exportLaeuft === 'json' ? 'Wird erstellt...' : 'Vollständige Sicherung (JSON)'}
                </Button>
                <Button
                  onClick={() => exportieren('csv')}
                  disabled={beschaeftigt}
                  variant="outline"
                  className="flex items-center justify-center gap-2 h-12 text-base"
                >
                  {exportLaeuft === 'csv' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  {exportLaeuft === 'csv' ? 'Wird erstellt...' : 'Tabelle für Excel (CSV)'}
                </Button>
                <Button asChild variant="outline" className="flex items-center justify-center gap-2 h-12 text-base md:col-span-2">
                  <Link href="/schiessnachweis/pdf-export">
                    <FileText className="h-4 w-4" />
                    PDF für Behörden
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="h-5 w-5" />
                Import
              </CardTitle>
              <CardDescription>
                Wähle eine Sicherung (.json) oder eine CSV-Datei. Bereits vorhandene Einträge werden übersprungen.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <Button
                  onClick={() => dateiRef.current?.click()}
                  disabled={beschaeftigt}
                  variant="outline"
                  className="flex items-center justify-center gap-2 h-12 w-full text-base"
                >
                  {importLaeuft ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {importLaeuft ? 'Import läuft...' : 'Datei importieren'}
                </Button>
                <input
                  ref={dateiRef}
                  type="file"
                  accept=".json,.csv,text/csv,application/json"
                  onChange={handleImport}
                  disabled={beschaeftigt}
                  className="hidden"
                />

                {importFehler && (
                  <div role="alert" className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm">
                    {importFehler}
                  </div>
                )}

                {importErgebnis && (
                  <div role="status" className="rounded-lg border bg-muted/40 p-3 text-sm space-y-2">
                    <p className="font-medium">
                      {importErgebnis.neu} übernommen, {importErgebnis.doppelt} doppelt übersprungen, {importErgebnis.fehlerhaft.length} fehlerhaft
                    </p>
                    {importErgebnis.fehlerhaft.length > 0 && (
                      <div>
                        <p className="text-muted-foreground">Fehlerhafte Zeilen:</p>
                        <ul className="list-disc pl-5 break-words">
                          {importErgebnis.fehlerhaft.slice(0, 5).map((zeile, i) => (
                            <li key={i}>{zeile}</li>
                          ))}
                        </ul>
                        {importErgebnis.fehlerhaft.length > 5 && (
                          <p className="text-muted-foreground mt-1">
                            und {importErgebnis.fehlerhaft.length - 5} weitere
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Hinweise</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p><strong>Sicherung (JSON):</strong> Enthält alle Angaben inklusive Serien und Zehntelwerten. Empfohlen als Backup.</p>
                <p><strong>CSV:</strong> Zum Ansehen und Bearbeiten in Excel. Beim Speichern in Excel das Trennzeichen Semikolon beibehalten.</p>
                <p><strong>PDF:</strong> Offizieller Nachweis für die Waffenbehörde.</p>
                <p><strong>Datenbank:</strong> Deine Einträge werden automatisch online gespeichert und sind auf mehreren Geräten verfügbar.</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
