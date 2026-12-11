"use client";

import { NurAngemeldet } from '@/components/schiessnachweis/NurAngemeldet';
import { useState, useEffect, useMemo, useRef } from "react";
import { logError } from '@/lib/utils/secure-logger';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { ArrowLeft, TrendingUp, Calendar, Target, Trophy } from "lucide-react";
import Link from "next/link";
import { SchießnachweisService } from "@/lib/services/schiessnachweis-service";
import { SchießEintrag } from "@/types/schiessnachweis";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts';
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { zahlDe } from '@/lib/schiessnachweis/ergebnis';
import {
  ZEITRAUM_STANDARD,
  besteJeGruppe,
  disziplinVerteilung,
  filterGruppe,
  filterZeitraum,
  gruppenLabel,
  gruppenOptionen,
  gruppenRangliste,
  trainingVsWettkampf,
  verlaufPunkte,
  wochentagsVerteilung,
  zeitraumOptionen,
  type VerlaufPunkt,
} from '@/lib/schiessnachweis/statistik-auswertung';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#e76f51', '#2a9d8f'];

function VerlaufTooltip({ active, payload, einheit }: { active?: boolean; payload?: Array<{ payload: VerlaufPunkt }>; einheit: 'proSchuss' | 'ergebnis' }) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border bg-background p-3 text-sm shadow-md">
      <div className="font-semibold">{p.datumLang}</div>
      <div>{p.disziplin} · {p.schussAnzahl} Schuss</div>
      <div className="text-muted-foreground">{p.typ === 'training' ? 'Training' : 'Wettkampf'}</div>
      <div className="mt-1 font-medium">
        {zahlDe(p.ganz, 0)} Ringe{p.zehntel !== null ? ` (${zahlDe(p.zehntel, 1)} mit Zehntel)` : ''}
      </div>
      {einheit === 'proSchuss' && <div>{zahlDe(p.proSchuss, 2)} Ringe pro Schuss</div>}
    </div>
  );
}

function StatistikenPageInhalt() {
  const [einträge, setEinträge] = useState<SchießEintrag[]>([]);
  const [filterGruppeWert, setFilterGruppeWert] = useState<string>("alle");
  const [filterZeitraumWert, setFilterZeitraumWert] = useState<string>(ZEITRAUM_STANDARD);
  const [isLoading, setIsLoading] = useState(true);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const zeitraumAngepasst = useRef(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    setLadeFehler(null);
    try {
      const data = await SchießnachweisService.getEinträge();
      setEinträge(data);
      // Nur ältere Einträge vorhanden: nicht mit einer leeren 12-Monats-Ansicht starten
      if (!zeitraumAngepasst.current) {
        zeitraumAngepasst.current = true;
        if (data.length > 0 && filterZeitraum(data, ZEITRAUM_STANDARD).length === 0) setFilterZeitraumWert('alle');
      }
    } catch (error) {
      logError('Fehler beim Laden der Daten:', error);
      setLadeFehler(error instanceof Error && (error as any).code === 'auth-timeout' ? error.message : behandleLadefehler(error));
    } finally {
      setIsLoading(false);
    }
  };

  const zeitraumOpt = useMemo(() => zeitraumOptionen(einträge), [einträge]);
  const imZeitraum = useMemo(() => filterZeitraum(einträge, filterZeitraumWert), [einträge, filterZeitraumWert]);
  const gruppenOpt = useMemo(() => gruppenOptionen(imZeitraum), [imZeitraum]);

  // Gewählte Gruppe nur gültig, wenn sie im Zeitraum vorkommt
  const aktiveGruppe = filterGruppeWert !== "alle" && gruppenOpt.some(o => o.value === filterGruppeWert) ? filterGruppeWert : "alle";
  const gefiltert = useMemo(() => filterGruppe(imZeitraum, aktiveGruppe), [imZeitraum, aktiveGruppe]);

  const modus = aktiveGruppe === "alle" ? 'proSchuss' : 'ergebnis';
  const verlauf = useMemo(() => verlaufPunkte(gefiltert, modus), [gefiltert, modus]);
  const verteilung = useMemo(() => disziplinVerteilung(gefiltert), [gefiltert]);
  const tvw = useMemo(() => trainingVsWettkampf(gefiltert), [gefiltert]);
  const rangliste = useMemo(() => gruppenRangliste(gefiltert), [gefiltert]);
  const wochentage = useMemo(() => wochentagsVerteilung(gefiltert), [gefiltert]);
  const beste = useMemo(() => besteJeGruppe(gefiltert, 5), [gefiltert]);

  const tvwDaten = [
    { name: 'Training', anzahl: tvw.training.anzahl },
    { name: 'Wettkampf', anzahl: tvw.wettkampf.anzahl },
  ];

  const filterZurücksetzen = () => {
    setFilterZeitraumWert('alle');
    setFilterGruppeWert('alle');
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-7xl">
      <div className="mb-4">
        <Button asChild variant="ghost" className="mb-2 -ml-3">
          <Link href="/schiessnachweis">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Zurück zum Schießnachweis
          </Link>
        </Button>

        <h1 className="text-2xl font-bold flex items-center gap-2">
          <TrendingUp className="h-6 w-6" />
          Statistiken & Analysen
        </h1>
        <p className="text-muted-foreground">
          Auswertung deiner Schießaktivitäten
        </p>
      </div>

      {/* Filter */}
      <Card className="mb-6">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label htmlFor="stat-zeitraum" className="text-sm font-medium mb-1 block">Zeitraum</label>
              <NativeSelect
                id="stat-zeitraum"
                value={filterZeitraumWert}
                onValueChange={setFilterZeitraumWert}
                options={zeitraumOpt}
                className="h-11 text-base"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="stat-disziplin" className="text-sm font-medium mb-1 block">Disziplin</label>
              <NativeSelect
                id="stat-disziplin"
                value={aktiveGruppe}
                onValueChange={setFilterGruppeWert}
                options={[{ value: "alle", label: "Alle Disziplinen" }, ...gruppenOpt]}
                className="h-11 text-base"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Ergebnisse siehst du mit Zehntel, wo sie erfasst sind, sonst in ganzen Ringen. Verschiedene Disziplinen und Schusszahlen werden nie zusammen gemittelt.
          </p>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="text-center py-8">
          <p className="text-muted-foreground">Lade Statistiken...</p>
        </div>
      ) : ladeFehler ? (
        <FehlerKarte
          titel="Statistiken konnten nicht geladen werden"
          meldung={ladeFehler}
          onRetry={loadData}
        />
      ) : einträge.length === 0 ? (
        <Card>
          <CardContent className="text-center py-8">
            <Target className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">Keine Daten verfügbar</h3>
            <p className="text-muted-foreground mb-4">
              Trage erst einige Schießaktivitäten ein, um Statistiken zu sehen.
            </p>
            <Button asChild>
              <Link href="/schiessnachweis/neuer-eintrag">
                Ersten Eintrag erstellen
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : gefiltert.length === 0 ? (
        <Card>
          <CardContent className="text-center py-8">
            <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">Keine Einträge im gewählten Zeitraum</h3>
            <p className="text-muted-foreground mb-4">
              Für diese Auswahl gibt es keine Einträge. Weite den Zeitraum aus.
            </p>
            <Button onClick={filterZurücksetzen}>Alle Einträge anzeigen</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Leistungsentwicklung */}
          <Card>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle>Leistungsentwicklung</CardTitle>
              <CardDescription>
                {modus === 'proSchuss'
                  ? 'Ringe pro Schuss, damit verschiedene Disziplinen und Schusszahlen vergleichbar sind. Wähle eine Disziplin, um das Ergebnis zu sehen.'
                  : `Ergebnis in Ringen: ${gruppenLabel(aktiveGruppe)}. Zehntel, wo erfasst.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              {verlauf.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">
                  Keine Einträge mit gültigem Ergebnis und Schusszahl im gewählten Zeitraum.
                </p>
              ) : (
                <div className="h-[260px] sm:h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={verlauf} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="idx"
                        minTickGap={32}
                        tick={{ fontSize: 11 }}
                        tickFormatter={(i: number) => verlauf[i]?.datumKurz ?? ''}
                      />
                      <YAxis
                        domain={['auto', 'auto']}
                        width={44}
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v: number) => zahlDe(v, modus === 'proSchuss' ? 1 : undefined)}
                      />
                      <Tooltip content={<VerlaufTooltip einheit={modus} />} />
                      <Line
                        type="monotone"
                        dataKey="y"
                        stroke="#0088FE"
                        name={modus === 'proSchuss' ? 'Ringe pro Schuss' : 'Ergebnis'}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Training vs Wettkampf */}
            <Card>
              <CardHeader className="p-4 sm:p-6">
                <CardTitle>Training vs Wettkampf</CardTitle>
                <CardDescription>Anzahl der Einträge und Durchschnitt in Ringen pro Schuss</CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0 space-y-4">
                <div className="h-[160px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={tvwDaten} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => [`${v} Einträge`, 'Anzahl']} />
                      <Bar dataKey="anzahl" fill="#0088FE" name="Einträge" isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-muted/30 p-3">
                    <div className="text-muted-foreground">Training</div>
                    <div className="font-semibold">
                      {tvw.training.proSchuss !== null ? `Ø ${zahlDe(tvw.training.proSchuss, 2)} Ringe/Schuss` : 'Kein Durchschnitt'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-muted/30 p-3">
                    <div className="text-muted-foreground">Wettkampf</div>
                    <div className="font-semibold">
                      {tvw.wettkampf.proSchuss !== null ? `Ø ${zahlDe(tvw.wettkampf.proSchuss, 2)} Ringe/Schuss` : 'Kein Durchschnitt'}
                    </div>
                  </div>
                </div>
                {tvw.vergleichMoeglich ? (
                  <p className="text-sm rounded-lg bg-blue-50 dark:bg-blue-950/20 p-3">
                    {tvw.trend === 'wettkampf-besser' && 'Im Wettkampf triffst du pro Schuss im Schnitt besser als im Training.'}
                    {tvw.trend === 'training-besser' && 'Im Training triffst du pro Schuss im Schnitt besser als im Wettkampf.'}
                    {tvw.trend === 'gleich' && 'Training und Wettkampf liegen pro Schuss gleichauf.'}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Für einen Vergleich brauchst du Einträge mit Ergebnis sowohl im Training als auch im Wettkampf.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Disziplinen-Verteilung */}
            <Card>
              <CardHeader className="p-4 sm:p-6">
                <CardTitle>Disziplinen-Verteilung</CardTitle>
                <CardDescription>Anteil der Einträge je Disziplin</CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                <div className="h-[180px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={verteilung} cx="50%" cy="50%" outerRadius={75} dataKey="anzahl" nameKey="name" isAnimationActive={false}>
                        {verteilung.map((v, index) => (
                          <Cell key={v.name} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v, n) => [`${v} Einträge`, String(n)]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {verteilung.map((v, index) => (
                    <li key={v.name} className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                        <span className="truncate">{v.name}</span>
                      </span>
                      <span className="shrink-0 text-muted-foreground">{v.anzahl} · {v.prozent} %</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Disziplin-Vergleich */}
          <Card>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle>Disziplin-Vergleich</CardTitle>
              <CardDescription>Durchschnitt je Disziplin und Schusszahl, sortiert nach Ringen pro Schuss</CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              {rangliste.length === 0 ? (
                <p className="text-sm text-muted-foreground">Keine Einträge mit gültigem Ergebnis und Schusszahl.</p>
              ) : (
                <div className="space-y-3">
                  {rangliste.map((g, index) => (
                    <div key={g.schluessel} className="flex items-center justify-between gap-3 p-3 bg-muted/30 rounded-lg">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-6 w-6 shrink-0 items-center justify-center bg-primary text-primary-foreground rounded-full text-xs font-bold">
                          {index + 1}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium">{g.label}</div>
                          <div className="text-sm text-muted-foreground">
                            {g.gueltig} {g.gueltig === 1 ? 'Eintrag' : 'Einträge'} · {g.schiesstage} {g.schiesstage === 1 ? 'Schießtag' : 'Schießtage'}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-bold text-lg">{zahlDe(g.durchschnittProSchuss, 2)}</div>
                        <div className="text-xs text-muted-foreground">
                          Ringe/Schuss
                          {g.durchschnitt !== null && <> · Ø {zahlDe(g.durchschnitt, g.mitZehntel ? 1 : 0)}</>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Wochenmuster */}
          <Card>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                Wochenmuster
              </CardTitle>
              <CardDescription>An welchen Wochentagen du schießt (Schießtage)</CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              <div className="h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={wochentage} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="tag" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => [`${v} Schießtage`, 'Anzahl']} />
                    <Bar dataKey="anzahl" fill="#8B5CF6" name="Schießtage" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Beste Ergebnisse */}
          <Card>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5" />
                Beste Ergebnisse
              </CardTitle>
              <CardDescription>Top 5 je Disziplin und Schusszahl im gewählten Zeitraum</CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              {beste.length > 0 ? (
                <div className="space-y-5">
                  {beste.map((gruppe) => (
                    <div key={gruppe.schluessel}>
                      <h4 className="mb-2 text-sm font-semibold">{gruppe.label}</h4>
                      <div className="space-y-2">
                        {gruppe.eintraege.map((result) => (
                          <div key={result.id} className="flex items-center justify-between gap-3 p-3 bg-muted/30 rounded-lg">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-primary text-primary-foreground rounded-full text-sm font-bold">
                                {result.rang}
                              </div>
                              <div className="min-w-0">
                                <div className="font-medium">
                                  {zahlDe(result.ganz, 0)} Ringe{result.zehntel !== null ? ` (${zahlDe(result.zehntel, 1)})` : ''}
                                </div>
                                <div className="text-sm text-muted-foreground">
                                  {format(result.datum, 'dd.MM.yyyy', { locale: de })}
                                </div>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="text-sm font-medium">
                                {result.typ === 'training' ? 'Training' : 'Wettkampf'}
                              </div>
                              {result.standort && <div className="text-xs text-muted-foreground">{result.standort}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-4">
                  Keine Ergebnisse im gewählten Zeitraum gefunden.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function StatistikenPage() {
  return (
    <NurAngemeldet zielPfad="/schiessnachweis/statistiken">
      <StatistikenPageInhalt />
    </NurAngemeldet>
  );
}
