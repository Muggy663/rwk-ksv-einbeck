"use client";
import { useState, useEffect } from 'react';
import { logError, logWarn } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Info, Lock, LogIn, FileText, BarChart3, Loader2 } from 'lucide-react';
import { SearchBar } from './SearchBar';
import Link from 'next/link';
import { DocumentCard } from './DocumentCard';
import { Document } from '@/lib/services/document-service';
import { useAuth } from '@/hooks/use-auth';
import { authFetch } from '@/lib/auth/authFetch';
import { BackButton } from '@/components/ui/back-button';
import { EmptyState } from '@/components/ui/empty-state';

export default function DokumentePage() {
  const [activeTab, setActiveTab] = useState<string>('ausschreibungen');
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nurStatischeListe, setNurStatischeListe] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Auth-Kontext verwenden
  const { user, userAppPermissions } = useAuth();
  
  // Prüfen, ob der Benutzer Vereinsvertreter, Mannschaftsführer oder Admin ist
  const [isAuthorized, setIsAuthorized] = useState(false);
  
  // Prüfen, ob der Benutzer ein Admin ist
  const isAdmin = user?.email === 'admin@rwk-einbeck.de';

  // Benutzerrolle prüfen
  useEffect(() => {
    // Prüfen, ob der Benutzer eingeloggt ist
    if (user) {
      // Admin-Prüfung
      if (isAdmin) {
        setIsAuthorized(true);
        return;
      }
      
      // Prüfen, ob der Benutzer Vereinsvertreter oder Mannschaftsführer ist
      if (userAppPermissions && 
          (userAppPermissions.role === 'vereinsvertreter' || 
           userAppPermissions.role === 'mannschaftsfuehrer')) {
        setIsAuthorized(true);
        return;
      }
    }
    
    // Standardmäßig nicht autorisiert
    setIsAuthorized(false);
  }, [user, userAppPermissions, isAdmin]);

  // Alt-Links mit #ligalisten auf die eigene Ligalisten-Seite umleiten
  // (der frühere, nur per Hash erreichbare Ligalisten-Tab wurde entfernt).
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#ligalisten') {
      window.location.replace('/ligalisten');
    }
  }, []);

  useEffect(() => {
    async function loadDocuments() {
      try {
        setLoading(true);
        setError(null);
        setNurStatischeListe(false);
        let apiFehler = false;
        
        // Versuche zuerst, Dokumente von der MongoDB-API zu laden
        try {
          const apiResponse = await authFetch('/api/documents');
          if (apiResponse.ok) {
            const apiData = await apiResponse.json();
            if (apiData.documents && apiData.documents.length > 0) {

              
              // Filtere Dokumente basierend auf Benutzerrolle
              const filteredDocs = apiData.documents.filter((doc: Document) => {
                // Aktive Dokumente
                if (!doc.active) return false;
                
                // Wenn eingeschränkt und Benutzer nicht autorisiert ist, nicht anzeigen
                if (doc.restricted && !isAuthorized) return false;
                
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
          logWarn('Fehler beim Laden der Dokumente aus MongoDB, fallback zu JSON:', apiErr instanceof Error ? apiErr.message : String(apiErr));
        }
        
        // Fallback: Lade Dokumente aus der JSON-Datei
        const jsonResponse = await fetch('/data/documents.json', { signal: AbortSignal.timeout(15000) });
        if (!jsonResponse.ok) {
          throw new Error('Fehler beim Laden der Dokumente');
        }
        const jsonData = await jsonResponse.json();

        
        // Filtere Dokumente basierend auf Benutzerrolle
        const filteredDocs = jsonData.documents.filter((doc: Document) => {
          // Aktive Dokumente
          if (!doc.active) return false;
          
          // Wenn eingeschränkt und Benutzer nicht autorisiert ist, nicht anzeigen
          if (doc.restricted && !isAuthorized) return false;
          
          return true;
        });
        
        setDocuments(filteredDocs);
        if (apiFehler) setNurStatischeListe(true);
      } catch (err) {
        logError('Fehler beim Laden der Dokumente:', err);
        setError('Die Dokumente konnten nicht geladen werden.');
      } finally {
        setLoading(false);
      }
    }

    loadDocuments();
  }, [isAuthorized]);

  // Filtere Dokumente basierend auf der Suchanfrage
  const filterBySearch = (docs: Document[]) => {
    if (!searchQuery) return docs;
    
    const query = searchQuery.toLowerCase();
    return docs.filter(doc => 
      doc.title.toLowerCase().includes(query) || 
      doc.description.toLowerCase().includes(query)
    );
  };

  const ausschreibungen = filterBySearch(documents.filter(doc => doc.category === 'ausschreibung'));
  const formulare = filterBySearch(documents.filter(doc => doc.category === 'formular'));
  const ordnungen = filterBySearch(documents.filter(doc => doc.category === 'ordnung'));

  return (
    <div className="flex gap-6">
      {/* Sidebar Navigation */}
      <div className="hidden md:block w-64 flex-shrink-0">
        <div className="sticky top-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center">
                <FileText className="h-5 w-5 mr-2" />
                Dokumente
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              <button
                onClick={() => setActiveTab('ausschreibungen')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                  activeTab === 'ausschreibungen' 
                    ? 'bg-primary text-primary-foreground' 
                    : 'hover:bg-muted'
                }`}
              >
                📋 Ausschreibungen
              </button>
              <button
                onClick={() => setActiveTab('formulare')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                  activeTab === 'formulare' 
                    ? 'bg-primary text-primary-foreground' 
                    : 'hover:bg-muted'
                }`}
              >
                📝 Formulare
              </button>
              <button
                onClick={() => setActiveTab('ordnungen')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                  activeTab === 'ordnungen' 
                    ? 'bg-primary text-primary-foreground' 
                    : 'hover:bg-muted'
                }`}
              >
                📖 Regelwerke
              </button>
              <Link
                href="/ligalisten"
                className="block w-full text-left px-3 py-2 rounded-md text-sm transition-colors hover:bg-muted"
              >
                📊 Ligalisten & Handtabellen
              </Link>
            </CardContent>
          </Card>
          
          {/* Quick Actions */}
          <Card className="mt-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Schnellzugriff</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Link href="/handzettel-generator" className="block">
                <Button variant="outline" size="sm" className="w-full justify-start text-xs">
                  <FileText className="h-4 w-4 mr-2" />
                  Handzettel erstellen
                </Button>
              </Link>
              <Link href="/gesamtergebnisliste-generator" className="block">
                <Button variant="outline" size="sm" className="w-full justify-start text-xs">
                  <BarChart3 className="h-4 w-4 mr-2" />
                  Gesamtergebnisliste
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
      
      {/* Main Content */}
      <div className="flex-1 space-y-4 md:space-y-6 px-2 md:px-0">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center">
            <BackButton className="mr-2" fallbackHref="/" />
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-primary">Dokumente & Ausschreibungen</h1>
              <p className="text-sm md:text-base text-muted-foreground">Offizielle Dokumente und Formulare des KSV Einbeck</p>
            </div>
          </div>
          <SearchBar 
            onSearch={(query) => setSearchQuery(query)} 
            placeholder="Dokumente durchsuchen..." 
          />
        </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : error ? (
        <Card>
          <CardContent className="pt-6 text-center text-muted-foreground">
            {error}
          </CardContent>
        </Card>
      ) : (
        <>
        {nurStatischeListe && <p role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200">Die aktuelle Dokumentenliste konnte nicht vom Server geladen werden. Angezeigt wird eine gespeicherte Liste, die nicht auf dem neuesten Stand sein muss.</p>}
        <Tabs defaultValue="ausschreibungen" value={activeTab} onValueChange={setActiveTab} className="w-full">
          {/* Mobile Tabs - nur auf kleinen Bildschirmen sichtbar */}
          <div className="md:hidden mb-4 space-y-2">
            <TabsList className="grid grid-cols-3 gap-1 h-auto w-full">
              <TabsTrigger value="ausschreibungen" className="text-xs px-2 py-2">Ausschreibungen</TabsTrigger>
              <TabsTrigger value="formulare" className="text-xs px-2 py-2">Formulare</TabsTrigger>
              <TabsTrigger value="ordnungen" className="text-xs px-2 py-2">Regelwerke</TabsTrigger>
            </TabsList>
            <Link href="/ligalisten" className="block">
              <Button variant="outline" size="sm" className="w-full justify-start text-xs">
                <BarChart3 className="h-4 w-4 mr-2" />
                Ligalisten & Handtabellen
              </Button>
            </Link>
          </div>

          <TabsContent value="ausschreibungen" className="space-y-4">
            <h2 className="text-lg md:text-xl font-semibold mb-3 md:mb-4">Aktuelle Ausschreibungen</h2>
            {ausschreibungen.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="Keine Ausschreibungen"
                description={searchQuery ? "Keine Treffer für Ihre Suche" : "Aktuell sind keine Ausschreibungen verfügbar"}
              />
            ) : (
              ausschreibungen.map(doc => (
                <DocumentCard key={doc.id} document={doc} />
              ))
            )}
          </TabsContent>

          <TabsContent value="formulare" className="space-y-4">
            <h2 className="text-lg md:text-xl font-semibold mb-3 md:mb-4">Formulare</h2>
            {formulare.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="Keine Formulare"
                description={searchQuery ? "Keine Treffer für Ihre Suche" : "Aktuell sind keine Formulare verfügbar"}
              />
            ) : (
              formulare.map(doc => (
                <DocumentCard key={doc.id} document={doc} />
              ))
            )}
          </TabsContent>

          <TabsContent value="ordnungen" className="space-y-4">
            <h2 className="text-lg md:text-xl font-semibold mb-3 md:mb-4">Regelwerke</h2>
            {ordnungen.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="Keine Regelwerke"
                description={searchQuery ? "Keine Treffer für Ihre Suche" : "Aktuell sind keine Regelwerke verfügbar"}
              />
            ) : (
              ordnungen.map(doc => (
                <DocumentCard key={doc.id} document={doc} />
              ))
            )}
          </TabsContent>
        </Tabs>
        </>
      )}

      <Card className="mt-8 bg-muted/30">
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Info className="h-5 w-5 mr-2" />
            Hinweis
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p>
            Alle offiziellen Dokumente werden hier zentral bereitgestellt. Bei Fragen zu den Dokumenten wenden Sie sich bitte an den Rundenwettkampfleiter oder nutzen Sie das <Link href="/support" className="text-primary hover:underline">Support-Formular</Link>.
          </p>
          
          {!user && (
            <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-md flex items-start">
              <LogIn className="h-5 w-5 text-blue-600 dark:text-blue-400 mr-2 mt-0.5" />
              <div>
                <p className="font-medium text-blue-800 dark:text-blue-200">Eingeschränkte Dokumente & Datenschutz</p>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  Einige Dokumente sind nur für angemeldete Vereinsvertreter sichtbar. In den öffentlichen Handzettel-Generatoren werden keine sensiblen Kontaktdaten der Mannschaftsführer angezeigt.
                  <Link href="/login" className="ml-1 text-primary hover:underline">Jetzt anmelden</Link>
                </p>
              </div>
            </div>
          )}
          
          {isAuthorized && (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-md flex items-start">
              <Lock className="h-5 w-5 text-amber-600 mr-2 mt-0.5" />
              <div>
                <p className="font-medium text-amber-800">Vereinsvertreter/Mannschaftsführer-Zugang</p>
                <p className="text-sm text-amber-700">
                  Sie sehen zusätzliche Dokumente, die nur für Vereinsvertreter und Mannschaftsführer sichtbar sind.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      </div>
    </div>
  );
}
