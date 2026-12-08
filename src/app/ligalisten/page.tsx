"use client";
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FileText, BarChart3, Calendar, Filter, Loader2 } from 'lucide-react';
import { LigaGrouping } from '../dokumente/LigaGrouping';
import { NativeSelect } from '@/components/ui/native-select';
import Link from 'next/link';
import { Document } from '@/lib/services/document-service';
import { useAuth } from '@/hooks/use-auth';
import { authFetch } from '@/lib/auth/authFetch';
import { BackButton } from '@/components/ui/back-button';
import { logError } from '@/lib/utils/secure-logger';
import { EmptyState } from '@/components/ui/empty-state';
import { collection } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { db } from '@/lib/firebase/config';

export default function LigalistenPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [nurStatischeListe, setNurStatischeListe] = useState(false);
  const [jahreFehler, setJahreFehler] = useState(false);
  const [dokFehler, setDokFehler] = useState(false);
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());

  // Auswählbare Jahre: die tatsächlich angelegten Saison-Jahre (aus 'seasons'),
  // nicht ein fest verdrahtetes Fenster. So erscheinen genau die richtigen
  // Jahre (z. B. die laufende Saison) und keine Jahre ohne Saison.
  const [years, setYears] = useState<string[]>([new Date().getFullYear().toString()]);

  const { user, userAppPermissions } = useAuth();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const isAdmin = user?.email === 'admin@rwk-einbeck.de';

  useEffect(() => {
    if (user) {
      if (isAdmin || userAppPermissions?.role === 'vereinsvertreter' || userAppPermissions?.role === 'mannschaftsfuehrer') {
        setIsAuthorized(true);
        return;
      }
    }
    setIsAuthorized(false);
  }, [user, userAppPermissions, isAdmin]);

  // Auswählbare Jahre aus den real angelegten Saisons laden.
  useEffect(() => {
    async function loadSeasonYears() {
      try {
        const snap = await getDocsRobust(collection(db, 'seasons'));
        const yearSet = new Set<string>();
        snap.forEach(d => {
          const cy = (d.data() as any).competitionYear;
          if (typeof cy === 'number' && !Number.isNaN(cy)) yearSet.add(cy.toString());
        });
        if (yearSet.size > 0) {
          // Neueste zuerst.
          const sorted = Array.from(yearSet).sort((a, b) => Number(b) - Number(a));
          setYears(sorted);
          // Vorauswahl: aktuelles Jahr, falls vorhanden – sonst das neueste.
          const current = new Date().getFullYear().toString();
          setSelectedYear(sorted.includes(current) ? current : sorted[0]);
        }
      } catch (error) {
        logError('Fehler beim Laden der Saison-Jahre:', error);
        // Fallback: aktuelles Jahr + 2 zurück, mit sichtbarem Hinweis (Jahre nicht vom Server bestätigt).
        setJahreFehler(true);
        const now = new Date().getFullYear();
        setYears([now.toString(), (now - 1).toString(), (now - 2).toString()]);
      }
    }
    loadSeasonYears();
  }, []);

  useEffect(() => {
    async function loadDocuments() {
      setNurStatischeListe(false);
      setDokFehler(false);
      let apiFehler = false;
      try {
        setLoading(true);
        
        try {
          const apiResponse = await authFetch('/api/documents');
          if (apiResponse.ok) {
            const apiData = await apiResponse.json();
            if (apiData.documents && apiData.documents.length > 0) {
              const filteredDocs = apiData.documents.filter((doc: Document) => {
                if (!doc.active) return false;
                if (doc.restricted && !isAuthorized) return false;
                if (doc.category !== 'ligaliste') return false;
                return true;
              });
              setDocuments(filteredDocs);
              setLoading(false);
              return;
            }
          } else {
            apiFehler = true;
          }
        } catch (apiErr) {
          apiFehler = true;
          logError('Fehler beim Laden der Dokumente aus MongoDB:', apiErr);
        }
        
        const jsonResponse = await fetch('/data/documents.json', { signal: AbortSignal.timeout(15000) });
        if (!jsonResponse.ok) {
          throw new Error('Fehler beim Laden der Dokumente');
        }
        const jsonData = await jsonResponse.json();
        
        const filteredDocs = jsonData.documents.filter((doc: Document) => {
          if (!doc.active) return false;
          if (doc.restricted && !isAuthorized) return false;
          if (doc.category !== 'ligaliste') return false;
          return true;
        });
        
        setDocuments(filteredDocs);
        if (apiFehler) setNurStatischeListe(true);
      } catch (err) {
        logError('Fehler beim Laden der Dokumente:', err);
        setDokFehler(true);
      } finally {
        setLoading(false);
      }
    }

    loadDocuments();
  }, [isAuthorized]);

  const filteredLigalisten = documents.filter(doc => 
    doc.title.includes(selectedYear) || 
    doc.description.includes(selectedYear) ||
    (!doc.title.match(/\b20\d{2}\b/) && !doc.description.match(/\b20\d{2}\b/))
  );

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="flex items-center mb-6">
        <BackButton className="mr-2" fallbackHref="/" />
        <div>
          <h1 className="text-3xl font-bold text-primary">Ligalisten & Handtabellen</h1>
          <p className="text-muted-foreground">Übersichten und Meldebögen für alle Ligen</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
        {nurStatischeListe && <p role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200">Die aktuelle Dokumentenliste konnte nicht vom Server geladen werden. Angezeigt wird eine gespeicherte Liste, die nicht auf dem neuesten Stand sein muss.</p>}
        {dokFehler && <p role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200">Die Dokumente konnten nicht geladen werden. Bitte Verbindung prüfen und die Seite neu laden.</p>}
        {jahreFehler && <p role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200">Die Saison-Jahre konnten nicht geladen werden. Die Jahresauswahl zeigt nur die letzten drei Jahre.</p>}
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-6">
              <CardTitle className="text-xl">Ligalisten & Handtabellen</CardTitle>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="border-2 border-primary/20 hover:border-primary/40 transition-colors">
                  <CardContent className="p-4 md:p-6">
                    <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
                      <div className="p-3 bg-muted rounded-lg w-fit">
                        <FileText className="h-6 w-6 md:h-8 md:w-8 text-primary" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-base md:text-lg mb-1 md:mb-2">Durchgangs-Meldebögen</h3>
                        <p className="text-xs md:text-sm text-muted-foreground mb-3 md:mb-4">Erstellen Sie Handzettel für einzelne Durchgänge</p>
                        <Link href="/handzettel-generator">
                          <Button className="w-full h-9 md:h-10 text-sm">
                            <FileText className="h-4 w-4 mr-2" />
                            Handzettel erstellen
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                
                <Card className="border-2 border-primary/20 hover:border-primary/40 transition-colors">
                  <CardContent className="p-4 md:p-6">
                    <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
                      <div className="p-3 bg-muted rounded-lg w-fit">
                        <BarChart3 className="h-6 w-6 md:h-8 md:w-8 text-primary" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-base md:text-lg mb-1 md:mb-2">Gesamtergebnislisten</h3>
                        <p className="text-xs md:text-sm text-muted-foreground mb-3 md:mb-4">Übersichten für alle 5 Durchgänge</p>
                        <Link href="/gesamtergebnisliste-generator">
                          <Button className="w-full h-9 md:h-10 text-sm">
                            <BarChart3 className="h-4 w-4 mr-2" />
                            Gesamtergebnisliste erstellen
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
              
              <div className="flex items-center gap-2 bg-muted/30 p-3 rounded-md">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <NativeSelect
                  value={selectedYear}
                  onValueChange={setSelectedYear}
                  placeholder="Jahr wählen"
                  options={years.map(year => ({ value: year, label: year }))}
                  className="w-[140px] h-10 text-base"
                />
                <span className="text-xs text-muted-foreground">Jahr für hochgeladene Dokumente filtern</span>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {documents.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="Keine Dokumente verfügbar"
                description="Es sind noch keine Ligalisten oder Handtabellen hochgeladen."
              />
            ) : filteredLigalisten.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title={`Keine Dokumente für ${selectedYear}`}
                description="Wählen Sie ein anderes Jahr oder erstellen Sie neue Dokumente."
              />
            ) : (
              <div className="space-y-4">
                <div className="bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-md p-3 flex items-start">
                  <Filter className="h-5 w-5 text-blue-600 dark:text-blue-400 mr-2 mt-0.5" />
                  <div>
                    <p className="text-sm text-blue-800 dark:text-blue-200">
                      Zeige Ligalisten & Handtabellen für <span className="font-medium">{selectedYear}</span>
                    </p>
                  </div>
                </div>
                
                <LigaGrouping documents={filteredLigalisten} />
              </div>
            )}
          </CardContent>
        </Card>
        </>
      )}
    </div>
  );
}
