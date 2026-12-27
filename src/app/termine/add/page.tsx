"use client";

import React, { useState, useEffect } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { CalendarIcon, HelpCircle, ArrowLeft } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { erfolg, fehler, grundAus } from '@/lib/ui/rueckmeldung';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { createEvent } from '@/lib/services/calendar-service';
import { useAuth } from '@/hooks/use-auth';
import { db } from '@/lib/firebase/config';
import { collection, query, orderBy } from 'firebase/firestore';
import { getDocsRobust } from '@/lib/firebase/get-docs-robust';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { containsProfanity, findProfanity } from '@/lib/utils/profanity-filter';

// Wandelt einen "YYYY-MM-DD"-Query-Parameter sicher (ohne Zeitzonen-Versatz)
// in ein lokales Datum um. Ungültige/fehlende Werte -> heute.
function parseDateParam(value: string | null): Date {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function AddTerminForm() {
  const { toast } = useToast();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();

  // Vorauswahl aus dem Kalender (?date=YYYY-MM-DD); sonst heute.
  const [date, setDate] = useState<Date | undefined>(() => parseDateParam(searchParams.get('date')));
  const [time, setTime] = useState("19:00");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [customLocation, setCustomLocation] = useState("");
  const [description, setDescription] = useState("");
  const [isKreisverband, setIsKreisverband] = useState(false);
  const [type, setType] = useState<string>("durchgang");
  const [popoverOpen, setPopoverOpen] = useState(false);
  
  const [locations, setLocations] = useState<string[]>([]);
  const [ortFehler, setOrtFehler] = useState<string | null>(null);
  const [ortVersuch, setOrtVersuch] = useState(0);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Prüfen, ob der Benutzer eingeloggt ist
  useEffect(() => {
    // Erst entscheiden, wenn die Anmeldung geprüft ist. Sonst wird ein angemeldeter
    // Nutzer beim Neuladen der Seite kurz als 'nicht angemeldet' behandelt.
    if (authLoading) return;
    if (!user) {
      toast({
        title: 'Zugriff verweigert',
        description: 'Sie müssen angemeldet sein, um Termine zu erstellen.',
        variant: 'destructive'
      });
      router.push('/termine');
    }
  }, [user, authLoading, router, toast]);
  
  // Entfernt - keine automatische Vorauswahl mehr
  
  // Entfernt - keine automatische Vorauswahl mehr
  
  // Lade Clubs aus der Datenbank
  useEffect(() => {
    const loadClubs = async () => {
      setOrtFehler(null);
      try {
        const clubsQuery = query(
          collection(db, 'clubs'),
          orderBy('name', 'asc')
        );
        
        const snapshot = await getDocsRobust(clubsQuery);
        
        if (!snapshot.empty) {
          const clubLocations = snapshot.docs
            .filter(doc => {
              const data = doc.data();
              return !data.name.toLowerCase().includes('development') && 
                     !/\btest\b/i.test(data.name); // nur echte Test-Einträge, nicht Namen, die 'test' enthalten
            })
            .map(doc => {
              const data = doc.data();
              return data.shortName ? `${data.name} (${data.shortName})` : data.name;
            });
          setLocations(clubLocations);
        } else {
          setLocations([]);
        }
      } catch (error) {
        logError('Fehler beim Laden der Clubs:', error);
        // Keine erfundenen Standard-Orte: Fehlermeldung mit Wiederholung anzeigen
        setOrtFehler(behandleLadefehler(error));
      }
    };
    
    loadClubs();
  }, [ortVersuch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!date || !time || !title) {
      toast({
        title: 'Fehler',
        description: 'Bitte füllen Sie alle Pflichtfelder aus.',
        variant: 'destructive'
      });
      return;
    }
    
    setIsSubmitting(true);
    
    // Prüfe Titel auf verbotene Wörter
    if (containsProfanity(title)) {
      const forbiddenWords = findProfanity(title);
      alert(`Unerlaubter Inhalt im Titel: ${forbiddenWords.join(', ')}`);
      toast({
        title: 'Unerlaubter Inhalt',
        description: `Der Titel enthält unerlaubte Wörter: ${forbiddenWords.join(', ')}`,
        variant: 'destructive'
      });
      setIsSubmitting(false);
      return;
    }
    
    // Prüfe Beschreibung auf verbotene Wörter
    if (description && containsProfanity(description)) {
      const forbiddenWords = findProfanity(description);
      alert(`Unerlaubter Inhalt in der Beschreibung: ${forbiddenWords.join(', ')}`);
      toast({
        title: 'Unerlaubter Inhalt',
        description: `Die Beschreibung enthält unerlaubte Wörter: ${forbiddenWords.join(', ')}`,
        variant: 'destructive'
      });
      setIsSubmitting(false);
      return;
    }
    

    
    // Verwende den benutzerdefinierten Ort, wenn "other" ausgewählt wurde
    const finalLocation = location === 'other' ? customLocation : location;
    
    if (!finalLocation) {
      toast({
        title: 'Fehler',
        description: 'Bitte geben Sie einen Ort an.',
        variant: 'destructive'
      });
      setIsSubmitting(false); // sonst bleibt der Button auf 'Wird gespeichert...' hängen
      return;
    }
    
    try {
      const eventData = {
        title,
        date,
        time,
        location: finalLocation,
        leagueId: 'all',
        leagueName: 'Alle Ligen',
        type: type as 'durchgang' | 'kreismeisterschaft' | 'sitzung' | 'sonstiges',
        description,
        isKreisverband,
        createdBy: user?.email || 'Unbekannter Benutzer'
      };
      
      const eventId = await createEvent(eventData);
      
      if (eventId) {
        toast(erfolg('Termin angelegt', `„${title}“ in ${finalLocation} steht jetzt im Kalender.`));
        
        router.push('/termine');
      } else {
        throw new Error('Der Termin konnte nicht erstellt werden.');
      }
    } catch (error) {
      logError('Fehler beim Erstellen des Termins:', error);
      toast(fehler('Termin nicht angelegt', grundAus(error, 'Der Termin konnte nicht erstellt werden.'), 'Bitte prüfe die Angaben und versuche es noch einmal.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container py-8 max-w-3xl mx-auto">
      <Link href="/termine" className="flex items-center text-primary mb-6 hover:underline">
        <ArrowLeft className="h-4 w-4 mr-2" />
        Zurück zum Terminkalender
      </Link>
      
      <h1 className="text-3xl font-bold mb-6 text-primary">Neuen Termin erstellen</h1>
      
      <Card>
        <form onSubmit={handleSubmit}>
          <CardHeader>
            <CardTitle>Termindaten</CardTitle>
            <CardDescription>Bitte geben Sie die Details für den neuen Termin ein.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <div className="flex items-center">
                  <Label htmlFor="title">Titel</Label>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="h-4 w-4 ml-2 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="w-80">Geben Sie einen aussagekräftigen Titel ein, z.B. "3. Durchgang Kreisliga Luftgewehr"</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <Input 
                  id="title" 
                  placeholder="z.B. 3. Durchgang, 1. Kreisklasse, Kleinkaliber" 
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center">
                    <Label htmlFor="date">Datum</Label>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <HelpCircle className="h-4 w-4 ml-2 text-muted-foreground" />
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>Wählen Sie das Datum des Termins aus</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant={"outline"}
                        className="w-full justify-start text-left font-normal"
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date ? format(date, "PPP", { locale: de }) : <span>Datum auswählen</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={date}
                        onSelect={(date) => {
                          setDate(date);
                          setPopoverOpen(false); // Schließe das Popover nach der Auswahl
                        }}
                        initialFocus
                        locale={de}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                
                <div className="space-y-2">
                  <div className="flex items-center">
                    <Label htmlFor="time">Uhrzeit</Label>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <HelpCircle className="h-4 w-4 ml-2 text-muted-foreground" />
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>Geben Sie die Startzeit des Termins ein</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <Input
                    id="time"
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    required
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center">
                  <Label htmlFor="location">Ort</Label>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="h-4 w-4 ml-2 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Wählen Sie einen bekannten Ort aus oder geben Sie einen neuen ein</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <Select
                  value={location}
                  onValueChange={setLocation}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Ort auswählen oder eingeben" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((loc, index) => (
                      <SelectItem key={index} value={loc}>{loc}</SelectItem>
                    ))}
                    <SelectItem value="other">Anderer Ort...</SelectItem>
                  </SelectContent>
                </Select>
                {ortFehler && (
                  <div className="mt-2">
                    <FehlerKarte
                      kompakt
                      titel="Orte konnten nicht geladen werden"
                      meldung={ortFehler}
                      onRetry={() => setOrtVersuch((v) => v + 1)}
                    />
                  </div>
                )}
                {location === 'other' && (
                  <Input
                    className="mt-2"
                    placeholder="Ort eingeben"
                    value={customLocation}
                    onChange={(e) => setCustomLocation(e.target.value)}
                    required
                  />
                )}
                <p className="text-xs text-green-700 dark:text-green-400 mt-1">
                  📍 Tipp: Der gewählte Verein wird automatisch mit Google Maps verknüpft – die Anfahrt erscheint am Termin per Klick auf den Ort. Ein Maps-Link muss NICHT extra in die Beschreibung.
                </p>
              </div>
              

              
              <div className="space-y-2">
                <div className="flex items-center">
                  <Label htmlFor="type">Art des Termins</Label>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="h-4 w-4 ml-2 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Wählen Sie die Art des Termins aus</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <Select
                  value={type}
                  onValueChange={setType}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Typ auswählen" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="durchgang">Durchgang</SelectItem>
                    <SelectItem value="kreismeisterschaft">Kreismeisterschaft</SelectItem>
                    <SelectItem value="sitzung">Sitzung</SelectItem>
                    <SelectItem value="sonstiges">Sonstiges</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center">
                  <Label htmlFor="description">Beschreibung (optional)</Label>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="h-4 w-4 ml-2 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Fügen Sie bei Bedarf weitere Informationen hinzu</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <Textarea 
                  id="description" 
                  placeholder="Zusätzliche Informationen zum Termin..." 
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              
              <div className="flex items-center space-x-2 pt-2">
                <Checkbox 
                  id="kreisverband" 
                  checked={isKreisverband}
                  onCheckedChange={(checked) => setIsKreisverband(checked as boolean)}
                />
                <Label
                  htmlFor="kreisverband"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                >
                  Kreisverbandstermin
                </Label>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between [&>*]:w-full sm:[&>*]:w-auto">
            <Button variant="outline" type="button" asChild>
              <Link href="/termine">Abbrechen</Link>
            </Button>
            <Button type="submit" disabled={isSubmitting || (!!ortFehler && location !== 'other')}>
              {isSubmitting ? 'Wird gespeichert...' : 'Termin speichern'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

// useSearchParams() verlangt im App Router eine Suspense-Boundary.
export default function AddTerminPage() {
  return (
    <Suspense fallback={null}>
      <AddTerminForm />
    </Suspense>
  );
}
