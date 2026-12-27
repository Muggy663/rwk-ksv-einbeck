"use client";

import { AusstehendHinweis } from '@/components/schiessnachweis/AusstehendHinweis';
import { AnmeldungErforderlich } from '@/components/schiessnachweis/AnmeldungErforderlich';
import { useState, useEffect, useCallback } from "react";
import { logError } from '@/lib/utils/secure-logger';
import { Target, Plus, Calendar, TrendingUp, FileText, User, Trophy, Database, MailCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollToTopButton, usePullToRefresh } from "@/components/ui/mobile-enhancements";
import { SchießnachweisService } from "@/lib/services/schiessnachweis-service";
import { SchießStatistik, SchießEintrag } from "@/types/schiessnachweis";
import Link from "next/link";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { sendEmailVerification, type User as FirebaseUser } from 'firebase/auth';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { leseErgebnis, ergebnisText, zahlDe } from '@/lib/schiessnachweis/ergebnis';
import { useToast } from "@/hooks/use-toast";

function gueltigesDatum(wert: unknown): Date | null {
  if (!wert) return null;
  const d = wert instanceof Date ? wert : new Date(wert as string | number);
  return isNaN(d.getTime()) ? null : d;
}

function LetzteEinträgeCard({ ladeNr }: { ladeNr: number }) {
  const [einträge, setEinträge] = useState<SchießEintrag[]>([]);

  useEffect(() => {
    let aktiv = true;
    (async () => {
      try {
        const data = await SchießnachweisService.getEinträge();
        const zeit = (e: SchießEintrag) => gueltigesDatum(e.datum)?.getTime() ?? gueltigesDatum(e.createdAt)?.getTime() ?? 0;
        const angelegt = (e: SchießEintrag) => gueltigesDatum(e.createdAt)?.getTime() ?? 0;
        // Gleicher Tag: zuletzt angelegter Eintrag zuerst (sonst zufällige Reihenfolge)
        const sortiert = [...data].sort((a, b) => zeit(b) - zeit(a) || angelegt(b) - angelegt(a));
        if (aktiv) setEinträge(sortiert.slice(0, 3));
      } catch (error) {
        logError('Fehler beim Laden der letzten Einträge:', error);
      }
    })();
    return () => { aktiv = false; };
  }, [ladeNr]);

  if (einträge.length === 0) return null;

  return (
    <Card className="mb-6">
      <CardHeader className="pb-3">
        <CardTitle className="text-base sm:text-lg flex items-center gap-2">
          <Calendar className="h-4 w-4 sm:h-5 sm:w-5" />
          Letzte Aktivitäten
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {einträge.map((eintrag) => {
            const datum = gueltigesDatum(eintrag.datum);
            return (
              <div key={eintrag.id} className="flex items-center justify-between gap-3 p-3 bg-muted/40 rounded-xl border">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-base truncate">{eintrag.disziplin}</div>
                  <div className="text-sm text-muted-foreground">
                    {datum ? format(datum, 'dd.MM.yyyy', { locale: de }) : 'Datum unbekannt'} • {eintrag.schussAnzahl} Schüsse
                  </div>
                </div>
                <Badge variant={eintrag.typ === 'wettkampf' ? 'default' : 'secondary'} className="shrink-0 text-sm px-3 py-1">
                  {ergebnisText(leseErgebnis(eintrag))} Ringe
                </Badge>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

const TIPPS = [
  "Konzentriere dich auf deine Atmung und atme gleichmäßig ein und aus.",
  "Visiere immer mit dem gleichen Auge. Konsistenz ist der Schlüssel.",
  "Entspanne deine Schultern vor jedem Schuss. Verspannungen verschlechtern die Präzision.",
  "Nimm dir Zeit für jeden Schuss. Hektik führt zu Fehlern.",
  "Führe ein Schießtagebuch und dokumentiere deine Fortschritte.",
  "Übe regelmäßig Trockenübungen zu Hause, auch ohne Munition.",
  "Prüfe regelmäßig deine Ausrüstung. Saubere Waffen schießen besser.",
  "Bleibe körperlich fit. Ausdauer verbessert die Stabilität.",
  "Mentales Training ist genauso wichtig wie körperliches Training.",
  "Setze dir realistische Ziele und feiere kleine Erfolge.",
];

function TippDesTages() {
  const tipp = TIPPS[new Date().getDate() % TIPPS.length];
  return (
    <p className="mb-6 text-sm text-muted-foreground">
      <strong>Tipp des Tages:</strong> {tipp}
    </p>
  );
}

function EmailBestaetigung({ user }: { user: FirebaseUser }) {
  const { toast } = useToast();
  const [bestaetigt, setBestaetigt] = useState(user.emailVerified);
  const [sendet, setSendet] = useState(false);
  const [prueft, setPrueft] = useState(false);
  const [sperreBis, setSperreBis] = useState(0);
  const [jetzt, setJetzt] = useState(Date.now());
  const [hinweis, setHinweis] = useState<string | null>(null);

  useEffect(() => {
    if (sperreBis <= Date.now()) return;
    const t = setInterval(() => {
      setJetzt(Date.now());
      if (Date.now() >= sperreBis) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [sperreBis]);

  if (bestaetigt) return null;

  const rest = Math.max(0, Math.ceil((sperreBis - jetzt) / 1000));

  const erneutSenden = async () => {
    setSendet(true);
    setHinweis(null);
    try {
      await sendEmailVerification(user);
      setJetzt(Date.now());
      setSperreBis(Date.now() + 60000);
      setHinweis('Die Bestätigungs-Mail wurde gesendet. Schau auch im Spam-Ordner nach.');
    } catch (error) {
      logError('Bestätigungs-Mail konnte nicht gesendet werden:', error);
      const code = (error as { code?: string })?.code;
      setHinweis(
        code === 'auth/too-many-requests'
          ? 'Zu viele Anfragen. Bitte warte einige Minuten und versuche es dann erneut.'
          : 'Die Mail konnte nicht gesendet werden. Prüfe deine Verbindung und versuche es erneut.'
      );
    } finally {
      setSendet(false);
    }
  };

  const habeBestaetigt = async () => {
    setPrueft(true);
    setHinweis(null);
    try {
      await user.reload();
      if (user.emailVerified) {
        setBestaetigt(true);
        toast({ title: "E-Mail bestätigt", description: "Danke, deine E-Mail-Adresse ist bestätigt." });
      } else {
        setHinweis('Deine E-Mail-Adresse ist noch nicht bestätigt. Öffne den Link in der Mail und tippe danach erneut hier.');
      }
    } catch (error) {
      logError('Bestätigung konnte nicht geprüft werden:', error);
      setHinweis('Die Prüfung ist fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.');
    } finally {
      setPrueft(false);
    }
  };

  const erstellt = gueltigesDatum(user.metadata?.creationTime) ?? new Date();
  const frist = erstellt.getTime() + 7 * 24 * 60 * 60 * 1000;
  const tage = Math.max(0, Math.ceil((frist - Date.now()) / (24 * 60 * 60 * 1000)));
  const abgelaufen = tage === 0;

  return (
    <Card className={`mb-4 border-2 ${abgelaufen ? 'bg-red-50 dark:bg-red-950/20 border-red-400' : tage <= 2 ? 'bg-orange-50 dark:bg-orange-950/20 border-orange-400' : 'bg-yellow-50 dark:bg-yellow-950/20 border-yellow-300'}`}>
      <CardContent className="p-4 space-y-3">
        <div>
          <p className="font-semibold text-sm">
            {abgelaufen ? 'Bestätigungsfrist abgelaufen' : `Noch ${tage} ${tage === 1 ? 'Tag' : 'Tage'} zur E-Mail-Bestätigung`}
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            Bitte bestätige deine E-Mail-Adresse{user.email ? ` (${user.email})` : ''}. Schau auch im Spam-Ordner nach.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" className="h-11 text-base" onClick={erneutSenden} disabled={sendet || rest > 0}>
            {sendet ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            {rest > 0 ? `Erneut senden in ${rest} s` : 'Bestätigungs-Mail erneut senden'}
          </Button>
          <Button className="h-11 text-base" onClick={habeBestaetigt} disabled={prueft}>
            {prueft ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <MailCheck className="h-4 w-4 mr-2" />}
            Ich habe bestätigt
          </Button>
        </div>
        {hinweis && <p role="status" className="text-sm">{hinweis}</p>}
      </CardContent>
    </Card>
  );
}

export default function SchießnachweisPage() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [statistik, setStatistik] = useState<SchießStatistik | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [ladeNr, setLadeNr] = useState(0);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let aktiv = true;
    (async () => {
      try {
        const { auth } = await import('@/lib/firebase/config');
        unsubscribe = auth.onAuthStateChanged((u) => {
          if (!aktiv) return;
          setUser(u);
          setAuthLoading(false);
        });
      } catch {
        if (aktiv) setAuthLoading(false);
      }
    })();
    return () => { aktiv = false; unsubscribe?.(); };
  }, []);

  const uid = user?.uid;

  const loadStatistik = useCallback(async () => {
    if (!uid) return;
    setIsLoading(true);
    setLadeFehler(null);
    try {
      const stats = await SchießnachweisService.getStatistik();
      setStatistik(stats);
      setLadeNr((n) => n + 1);
    } catch (error) {
      logError('Fehler beim Laden der Statistik:', error);
      setStatistik(null);
      setLadeFehler(error instanceof Error && (error as any).code === 'auth-timeout' ? error.message : behandleLadefehler(error));
    } finally {
      setIsLoading(false);
    }
  }, [uid]);

  usePullToRefresh(async () => {
    await loadStatistik();
  });

  useEffect(() => {
    if (uid) void loadStatistik();
    else setStatistik(null);
  }, [uid, loadStatistik]);

  if (authLoading) {
    return (
      <div className="container mx-auto p-4 text-center">
        <div className="py-12">Lade...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto p-4 max-w-2xl">
        <div className="text-center mb-6 mt-2">
          <Target className="h-12 w-12 text-blue-600 mx-auto mb-3" />
          <h1 className="text-3xl sm:text-4xl font-bold mb-2 break-words">Schießnachweis</h1>
          <p className="text-base sm:text-lg text-muted-foreground">
            Das digitale Schießtagebuch für Sportschützen
          </p>
        </div>

        <ul className="mb-6 space-y-2 text-sm sm:text-base">
          <li className="flex items-start gap-3 rounded-lg border p-3">
            <Target className="h-5 w-5 mt-0.5 shrink-0 text-blue-600" />
            <span><strong>Training dokumentieren:</strong> Erfasse Trainings und Wettkämpfe digital.</span>
          </li>
          <li className="flex items-start gap-3 rounded-lg border p-3">
            <FileText className="h-5 w-5 mt-0.5 shrink-0 text-green-600" />
            <span><strong>PDF für Behörden:</strong> Nachweis für die Waffenbehörde.</span>
          </li>
        </ul>

        <AnmeldungErforderlich
          zielPfad="/schiessnachweis"
          text="Für den Schießnachweis brauchst du einen kostenlosen Account. Ein Login gilt auch für RWK/KM."
          buttonText="Anmelden oder registrieren"
        />
      </div>
    );
  }

  // Leer nur ohne jeden Eintrag (Einträge ohne Schusszahl zählen auch)
  const keineEinträge = !!statistik && statistik.letzteAktivität === null;
  const letzte = gueltigesDatum(statistik?.letzteAktivität);

  const kacheln = [
    { href: '/schiessnachweis/eintraege', label: 'Einträge', icon: Calendar },
    { href: '/schiessnachweis/statistiken', label: 'Statistiken', icon: TrendingUp },
    { href: '/schiessnachweis/pdf-export', label: 'PDF für Behörden', icon: FileText },
    { href: '/schiessnachweis/datensicherung', label: 'Datensicherung', icon: Database },
  ];

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-3xl">
      <div className="text-center mb-4">
        <h1 className="text-2xl sm:text-3xl font-bold flex items-center justify-center gap-2">
          <Target className="h-7 w-7 text-blue-600" />
          Schießnachweis
        </h1>
        {letzte && (
          <p className="text-sm text-muted-foreground mt-1">
            Letzte Aktivität: {format(letzte, 'EEEE, d. MMMM yyyy', { locale: de })}
          </p>
        )}
      </div>

      <AusstehendHinweis beiUebertragen={loadStatistik} />
      <EmailBestaetigung key={user.uid} user={user} />

      <Button asChild size="lg" className="w-full h-16 mb-6 text-lg font-semibold">
        <Link href="/schiessnachweis/neuer-eintrag">
          <Plus className="h-6 w-6 mr-2" />
          Neuer Eintrag
        </Link>
      </Button>

      {ladeFehler && !isLoading && (
        <div className="mb-6">
          <FehlerKarte titel="Statistik konnte nicht geladen werden" meldung={ladeFehler} onRetry={loadStatistik} />
        </div>
      )}

      {statistik && keineEinträge && (
        <Card className="mb-6 border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/20">
          <CardContent className="p-4 text-sm">
            <p className="font-semibold mb-1">Willkommen beim Schießnachweis</p>
            <p className="text-muted-foreground">
              Trage dein erstes Training oder deinen ersten Wettkampf ein. Danach siehst du hier deine Statistik.
            </p>
          </CardContent>
        </Card>
      )}

      {statistik && !keineEinträge && (
        <div className="mb-6">
          <div className="grid grid-cols-2 gap-3">
            <Card><CardContent className="p-4 text-center">
              <div className="text-2xl font-bold text-blue-600">{statistik.totalSchüsse}</div>
              <div className="text-sm text-muted-foreground">Schüsse gesamt</div>
            </CardContent></Card>
            <Card><CardContent className="p-4 text-center">
              <div className="text-2xl font-bold text-green-600">{statistik.schiesstage}</div>
              <div className="text-sm text-muted-foreground">Schießtage</div>
            </CardContent></Card>
            <Card><CardContent className="p-4 text-center">
              <div className="text-2xl font-bold text-purple-600">{zahlDe(statistik.durchschnittErgebnis, 2)}</div>
              <div className="text-sm text-muted-foreground">Ø Ringe/Schuss</div>
            </CardContent></Card>
            <Card><CardContent className="p-4 text-center">
              <div className="text-2xl font-bold text-orange-600">{zahlDe(statistik.bestesErgebnis, 2)}</div>
              <div className="text-sm text-muted-foreground">Bestes Ringe/Schuss</div>
            </CardContent></Card>
          </div>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            {statistik.totalTrainings} {statistik.totalTrainings === 1 ? 'Training' : 'Trainings'} · {statistik.totalWettkämpfe} {statistik.totalWettkämpfe === 1 ? 'Wettkampf' : 'Wettkämpfe'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 mb-6">
        {kacheln.map(({ href, label, icon: Icon }) => (
          <Button key={href} asChild variant="outline" className="h-20 flex-col gap-1.5 text-base font-semibold">
            <Link href={href}>
              <Icon className="h-6 w-6" />
              {label}
            </Link>
          </Button>
        ))}
      </div>

      {/* Spenden-Hinweis: bewusst weiter oben, auf dem Handy scrollt sonst niemand bis ans Ende */}
      <Card className="mb-6 border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/20">
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Die App ist kostenlos. Wenn sie dir hilft: Spendier mir eine Dose Diabolos. Kaffee lieber nicht, Koffein macht Schützen laut Studien eher schlechter. Freiwillig, hilft aber bei den Kosten für die Infrastruktur.
          </p>
          <Button asChild variant="outline" className="h-11 shrink-0">
            <a href="https://paypal.me/marcelbuenger1989" target="_blank" rel="noopener noreferrer">
              Dose Diabolos spendieren 🎯
            </a>
          </Button>
        </CardContent>
      </Card>

      {statistik && !keineEinträge && <LetzteEinträgeCard ladeNr={ladeNr} />}

      <Card className="mb-6">
        <CardContent className="p-4 space-y-3 text-sm text-muted-foreground">
          <p>Deine Einträge werden automatisch online gespeichert und sind auf allen deinen Geräten verfügbar. Sichere sie zusätzlich in der Datensicherung.</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button asChild variant="outline" className="h-11">
              <Link href="/schiessnachweis/profil"><User className="h-4 w-4 mr-2" />Mein Profil</Link>
            </Button>
            <Button asChild variant="outline" className="h-11">
              <Link href="/vereinszugang"><Trophy className="h-4 w-4 mr-2" />Vereinszugang (RWK/KM) beantragen</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <TippDesTages />

      <ScrollToTopButton />
    </div>
  );
}
