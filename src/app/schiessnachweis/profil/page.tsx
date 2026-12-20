"use client";

import { useCallback, useEffect, useState } from "react";
import { logError } from '@/lib/utils/secure-logger';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, User, Mail, Save, Undo2 } from "lucide-react";
import Link from "next/link";
import { auth, db } from '@/lib/firebase/config';
import { updateProfile, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { useToast } from "@/hooks/use-toast";
import { erfolg, fehler } from "@/lib/ui/rueckmeldung";
import { mitZeitlimit } from '@/lib/utils/retry';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { AnmeldungErforderlich } from '@/components/schiessnachweis/AnmeldungErforderlich';

// Nur diese Felder dürfen laut Firestore-Regeln zusammen (plus updatedAt) geändert werden.
const FELDER = ['displayName', 'lastName', 'verein', 'kreisverband', 'strasse', 'plz', 'wohnort'] as const;
type Feld = typeof FELDER[number];
type Formular = Record<Feld, string>;

const LEER: Formular = { displayName: '', lastName: '', verein: '', kreisverband: '', strasse: '', plz: '', wohnort: '' };
const ZEITLIMIT_MS = 20000;

const eingabeKlasse = "h-11 text-base md:text-base";

/** "Max Mustermann" ohne Nachnamen: am letzten Leerzeichen trennen. */
function namenTrennen(werte: Formular): Formular {
  const vor = werte.displayName.trim();
  if (!werte.lastName.trim() && vor.includes(' ')) {
    const pos = vor.lastIndexOf(' ');
    return { ...werte, displayName: vor.slice(0, pos).trim(), lastName: vor.slice(pos + 1).trim() };
  }
  return werte;
}

export default function ProfilPage() {
  const { toast } = useToast();
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authBereit, setAuthBereit] = useState(false);
  const [ladeNr, setLadeNr] = useState(0);
  const [laedt, setLaedt] = useState(true);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [dokExistiert, setDokExistiert] = useState(false);
  const [dokWerte, setDokWerte] = useState<Formular>(LEER);    // so liegt es in Firestore
  const [startWerte, setStartWerte] = useState<Formular>(LEER); // Ausgangslage im Formular (Namen ggf. getrennt)
  const [form, setForm] = useState<Formular>(LEER);
  const [speichert, setSpeichert] = useState(false);
  const [speicherFehler, setSpeicherFehler] = useState<string | null>(null);

  useEffect(() => {
    const abmelden = auth.onAuthStateChanged((u) => {
      setUser(u);
      setAuthBereit(true);
      if (!u) setLaedt(false);
    });
    return () => abmelden();
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    let aktiv = true;
    (async () => {
      setLaedt(true);
      setLadeFehler(null);
      try {
        const snap = await mitZeitlimit(getDoc(doc(db, 'user_permissions', uid)), ZEITLIMIT_MS);
        if (!aktiv) return;
        const d = snap.exists() ? snap.data() : {};
        const roh: Formular = { ...LEER };
        for (const f of FELDER) roh[f] = typeof d[f] === 'string' ? d[f] : '';
        const authName = auth.currentUser?.displayName || '';
        const grundlage: Formular = { ...roh, displayName: roh.displayName || authName };
        const start = namenTrennen(grundlage);
        setDokExistiert(snap.exists());
        setDokWerte(roh);
        setStartWerte(start);
        setForm(start);
      } catch (error) {
        logError('Fehler beim Laden der Profildaten:', error);
        if (aktiv) setLadeFehler('Dein Profil konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.');
      } finally {
        if (aktiv) setLaedt(false);
      }
    })();
    return () => { aktiv = false; };
  }, [uid, ladeNr]);

  const geaendert = FELDER.some((f) => form[f].trim() !== startWerte[f].trim());
  const kannSpeichern = !laedt && !ladeFehler && !speichert && geaendert;

  const setzeFeld = useCallback((feld: Feld, wert: string) => {
    setForm((alt) => ({ ...alt, [feld]: wert }));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !kannSpeichern) return;
    setSpeicherFehler(null);

    const neu: Formular = { ...LEER };
    for (const f of FELDER) neu[f] = form[f].trim();

    if (!neu.displayName) {
      setSpeicherFehler('Bitte gib einen Vornamen ein.');
      return;
    }

    // Nur geänderte Felder gegenüber dem gespeicherten Dokument schreiben.
    const aenderungen: Partial<Formular> = {};
    for (const f of FELDER) {
      if (neu[f] !== dokWerte[f]) aenderungen[f] = neu[f];
    }

    setSpeichert(true);
    try {
      const ref = doc(db, 'user_permissions', user.uid);
      if (dokExistiert) {
        if (Object.keys(aenderungen).length > 0) {
          await mitZeitlimit(updateDoc(ref, { ...aenderungen, updatedAt: new Date().toISOString() }), ZEITLIMIT_MS);
        }
      } else {
        // Neues Dokument: nur erlaubte Felder, keine Rollen-/userType-Felder.
        await mitZeitlimit(setDoc(ref, { ...neu, updatedAt: new Date().toISOString() }), ZEITLIMIT_MS);
        setDokExistiert(true);
      }
      setDokWerte(neu);
      setStartWerte(neu);
      setForm(neu);

      // Anzeigename in Firebase Auth: Fehler hier sind nicht kritisch, die Daten sind gespeichert.
      try {
        const vollerName = `${neu.displayName} ${neu.lastName}`.trim();
        await mitZeitlimit(updateProfile(user, { displayName: vollerName }), ZEITLIMIT_MS);
        await user.reload();
      } catch (nebenFehler) {
        logError('Auth-Anzeigename konnte nicht aktualisiert werden:', nebenFehler);
      }

      toast(erfolg('Profil gespeichert', 'Deine Änderungen sind gespeichert.'));
    } catch (error) {
      logError('Profil-Update fehlgeschlagen:', error);
      const code = (error as { code?: string })?.code;
      const grund = code === 'permission-denied'
        ? 'Speichern nicht erlaubt. Bitte melde dich ab und wieder an und versuche es erneut.'
        : 'Dein Profil konnte nicht gespeichert werden. Prüfe deine Verbindung und versuche es erneut. Deine Eingaben bleiben erhalten.';
      setSpeicherFehler(grund);
      toast(fehler('Profil nicht gespeichert', grund));
    } finally {
      setSpeichert(false);
    }
  };

  const zurueck = (
    <Button asChild variant="ghost" className="mb-4 h-11">
      <Link href="/schiessnachweis">
        <ArrowLeft className="h-4 w-4 mr-2" />
        Zurück zum Schießnachweis
      </Link>
    </Button>
  );

  if (!authBereit || (user && laedt && !ladeFehler)) {
    return (
      <div className="container mx-auto p-4 text-center">
        <div className="py-12">Lade...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto p-4 sm:p-6 max-w-2xl">
        {zurueck}
        <AnmeldungErforderlich zielPfad="/schiessnachweis/profil" text="Melde dich an, um dein Profil zu bearbeiten." />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-2xl">
      {zurueck}

      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center mb-4">
            <User className="h-6 w-6 text-blue-600 dark:text-blue-400" />
          </div>
          <CardTitle className="text-2xl">Mein Profil</CardTitle>
          <CardDescription>Deine persönlichen Daten</CardDescription>
        </CardHeader>
        <CardContent>
          {ladeFehler ? (
            <FehlerKarte
              titel="Profil konnte nicht geladen werden"
              meldung={ladeFehler}
              onRetry={() => setLadeNr((n) => n + 1)}
            />
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <Label htmlFor="email">E-Mail</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                  <Input id="email" type="email" value={user.email || ""} className={`pl-10 bg-muted ${eingabeKlasse}`} disabled />
                </div>
                <p className="text-xs text-muted-foreground mt-1">Die E-Mail-Adresse kann nicht geändert werden.</p>
              </div>

              <div>
                <Label htmlFor="displayName">Vorname</Label>
                <Input id="displayName" autoComplete="given-name" value={form.displayName} onChange={(e) => setzeFeld('displayName', e.target.value)} placeholder="Vorname" className={eingabeKlasse} required />
              </div>

              <div>
                <Label htmlFor="lastName">Nachname</Label>
                <Input id="lastName" autoComplete="family-name" value={form.lastName} onChange={(e) => setzeFeld('lastName', e.target.value)} placeholder="Nachname" className={eingabeKlasse} />
              </div>

              <div>
                <Label htmlFor="verein">Verein</Label>
                <Input id="verein" value={form.verein} onChange={(e) => setzeFeld('verein', e.target.value)} placeholder="z. B. KSV Einbeck" className={eingabeKlasse} />
              </div>

              <div>
                <Label htmlFor="kreisverband">Kreisverband</Label>
                <Input id="kreisverband" value={form.kreisverband} onChange={(e) => setzeFeld('kreisverband', e.target.value)} placeholder="z. B. Kreisverband Northeim" className={eingabeKlasse} />
              </div>

              <div>
                <Label htmlFor="strasse">Straße</Label>
                <Input id="strasse" autoComplete="street-address" value={form.strasse} onChange={(e) => setzeFeld('strasse', e.target.value)} placeholder="Straße und Hausnummer" className={eingabeKlasse} />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1">
                  <Label htmlFor="plz">PLZ</Label>
                  <Input id="plz" inputMode="numeric" autoComplete="postal-code" value={form.plz} onChange={(e) => setzeFeld('plz', e.target.value)} placeholder="12345" className={eingabeKlasse} />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="wohnort">Wohnort</Label>
                  <Input id="wohnort" autoComplete="address-level2" value={form.wohnort} onChange={(e) => setzeFeld('wohnort', e.target.value)} placeholder="Stadt" className={eingabeKlasse} />
                </div>
              </div>

              {speicherFehler && (
                <div role="alert" className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm">
                  {speicherFehler}
                </div>
              )}

              <div className="sticky bottom-0 -mx-6 -mb-6 flex gap-2 border-t bg-background/95 px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 flex-1 text-base"
                  disabled={!geaendert || speichert}
                  onClick={() => { setForm(startWerte); setSpeicherFehler(null); }}
                >
                  <Undo2 className="h-4 w-4 mr-2" />
                  Verwerfen
                </Button>
                <Button type="submit" className="h-12 flex-1 text-base" disabled={!kannSpeichern}>
                  <Save className="h-4 w-4 mr-2" />
                  {speichert ? 'Speichert...' : 'Speichern'}
                </Button>
              </div>
            </form>
          )}

          <div className="mt-8 p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
            <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2">E-Mail-Bestätigung</h4>
            <p className="text-sm">
              {user.emailVerified ? (
                <span className="text-green-700 dark:text-green-400">E-Mail bestätigt</span>
              ) : (
                <span className="text-yellow-700 dark:text-yellow-400">
                  E-Mail noch nicht bestätigt. Du kannst die Bestätigungs-Mail auf der Übersichtsseite erneut senden.
                </span>
              )}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
