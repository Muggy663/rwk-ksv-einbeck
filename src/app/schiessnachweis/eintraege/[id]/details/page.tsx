"use client";

import { useState, useEffect, useRef } from "react";
import { logError } from '@/lib/utils/secure-logger';
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FehlerKarte } from "@/components/ui/fehler-karte";
import { ArrowLeft, Calendar, Target, MapPin, Eye, Trash2, Edit } from "lucide-react";
import Link from "next/link";
import { SchießnachweisService } from "@/lib/services/schiessnachweis-service";
import { SchießEintrag, getDisziplinConfig } from "@/types/schiessnachweis";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { leseErgebnis, proSchuss, vergleichswert, zahlDe } from "@/lib/schiessnachweis/ergebnis";
import { loginUrlMitRueckkehr } from "@/lib/auth/login-redirect";
import { behandleLadefehler } from "@/lib/utils/verbindung";

const LISTE = "/schiessnachweis/eintraege";
type LadeStatus = 'laden' | 'fehler' | 'nichtGefunden' | 'abgemeldet' | 'bereit';

const gueltig = (d: unknown): d is Date => d instanceof Date && !isNaN(d.getTime());

export default function EintragDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const id = String(Array.isArray(params?.id) ? params.id[0] : params?.id ?? '');
  const [eintrag, setEintrag] = useState<SchießEintrag | null>(null);
  const [status, setStatus] = useState<LadeStatus>('laden');
  const [ladeFehler, setLadeFehler] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const loescht = useRef(false);

  const laden = async () => {
    if (!id) return;
    setStatus('laden');
    try {
      const einträge = await SchießnachweisService.getEinträge();
      const gefunden = einträge.find(e => e.id === id);
      if (!gefunden) {
        // Ohne Anmeldung ist die Liste leer: das ist kein "gibt es nicht"
        const { auth } = await import('@/lib/firebase/config');
        setStatus(auth.currentUser ? 'nichtGefunden' : 'abgemeldet');
        return;
      }
      setEintrag(gefunden);
      setStatus('bereit');
    } catch (error) {
      logError('Fehler beim Laden des Eintrags:', error);
      setLadeFehler(error instanceof Error && (error as { code?: string }).code === 'auth-timeout' ? error.message : behandleLadefehler(error));
      setStatus('fehler');
    }
  };

  useEffect(() => {
    laden();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const rahmen = (inhalt: React.ReactNode) => (
    <div className="container mx-auto p-4 sm:p-6 max-w-4xl">{inhalt}</div>
  );

  if (status === 'laden') {
    return rahmen(<div className="text-center py-8"><p>Lade Details...</p></div>);
  }
  if (status === 'fehler') {
    return rahmen(
      <div className="space-y-4">
        <FehlerKarte titel="Eintrag konnte nicht geladen werden" meldung={ladeFehler} onRetry={laden} />
        <Button asChild variant="outline"><Link href={LISTE}>Zurück zu den Einträgen</Link></Button>
      </div>
    );
  }
  if (status === 'abgemeldet') {
    return rahmen(
      <div className="text-center py-8 space-y-3">
        <p className="font-semibold">Du bist nicht angemeldet.</p>
        <p className="text-muted-foreground text-sm">Melde dich an, um diesen Eintrag zu sehen.</p>
        <Button asChild><Link href={loginUrlMitRueckkehr(`${LISTE}/${id}/details`)}>Zum Login</Link></Button>
      </div>
    );
  }
  if (status === 'nichtGefunden' || !eintrag) {
    return rahmen(
      <div className="text-center py-8 space-y-3">
        <p className="font-semibold">Eintrag nicht gefunden</p>
        <p className="text-muted-foreground text-sm">Dieser Eintrag existiert nicht (mehr). Vielleicht wurde er gelöscht.</p>
        <Button asChild><Link href={LISTE}>Zurück zu den Einträgen</Link></Button>
      </div>
    );
  }

  const w = leseErgebnis(eintrag);
  const config = getDisziplinConfig(eintrag.disziplin);
  // Höchstwert je Schuss: 10,9 nur, wenn mit Zehnteln gewertet wird
  const maxRing = config?.kommastellen && w.zehntel !== null ? 10.9 : 10;
  const wert = vergleichswert(w);
  const schnitt = proSchuss(wert, eintrag.schussAnzahl);
  const verlustProSchuss = schnitt === null ? null : Math.max(0, maxRing - schnitt);
  const maxPotenzial = eintrag.schussAnzahl > 0 ? eintrag.schussAnzahl * maxRing : null;
  const verloreneRinge = maxPotenzial === null ? null : Math.max(0, maxPotenzial - wert);
  const datumText = gueltig(eintrag.datum) ? format(eintrag.datum, 'EEEE, dd.MM.yyyy', { locale: de }) : '';
  const datumKurz = gueltig(eintrag.datum) ? format(eintrag.datum, 'dd.MM.yyyy') : '';
  const serien = Array.isArray(eintrag.serien) ? eintrag.serien : [];
  const alleSchuesse = serien.flatMap(s => (s.schuesse || [])).filter(s => typeof s.wert === 'number' && s.wert > 0);
  const trefferQuote8 = alleSchuesse.length > 0 ? (alleSchuesse.filter(s => s.wert >= 8).length / alleSchuesse.length) * 100 : null;
  const serienMitWert = serien.filter(s => s.summe > 0);
  const eintragsName = `${eintrag.disziplin}${datumKurz ? ` vom ${datumKurz}` : ''} (${zahlDe(w.ganz, 0)} Ringe)`;

  const kacheln: Array<{ wert: string; label: string; farbe: string }> = [];
  if (eintrag.schussAnzahl > 0) kacheln.push({ wert: String(eintrag.schussAnzahl), label: 'Schüsse', farbe: 'text-blue-600' });
  if (w.ganz > 0) kacheln.push({ wert: zahlDe(w.ganz, 0), label: 'Ganze Ringe', farbe: 'text-blue-600' });
  if (w.zehntel !== null) kacheln.push({ wert: zahlDe(w.zehntel, 1), label: 'Mit Zehntel', farbe: 'text-green-600' });
  if (schnitt !== null) kacheln.push({ wert: zahlDe(schnitt, 2), label: '⌀ pro Schuss', farbe: 'text-purple-600' });
  if (verlustProSchuss !== null) kacheln.push({ wert: zahlDe(verlustProSchuss, 2), label: 'Verlust/Schuss', farbe: 'text-red-600' });

  const handleDelete = async () => {
    if (loescht.current) return;
    if (!window.confirm(`${eintragsName} wirklich löschen?`)) return;
    loescht.current = true;
    setIsDeleting(true);
    try {
      await SchießnachweisService.deleteEintrag(eintrag.id);
      toast({ title: "Gelöscht", description: "Der Eintrag wurde gelöscht." });
      router.push(LISTE);
    } catch (error) {
      logError('Fehler beim Löschen:', error);
      toast({
        title: "Nicht gelöscht",
        description: error instanceof Error && error.message ? error.message : 'Der Eintrag konnte nicht gelöscht werden. Bitte versuche es erneut.',
        variant: "destructive",
        duration: 9000,
      });
      loescht.current = false;
      setIsDeleting(false);
    }
  };

  const hatZusatz = !!(eintrag.wetter || eintrag.munition || eintrag.waffe);

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-4xl">
      <div className="mb-6">
        <Button asChild variant="ghost" className="mb-4 min-h-[44px]">
          <Link href={LISTE}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Zurück zu den Einträgen
          </Link>
        </Button>

        <div className="flex items-center gap-3">
          <Eye className="h-8 w-8 text-blue-600" />
          <h1 className="text-3xl font-bold">Eintrag-Details</h1>
        </div>
      </div>

      {/* Hauptergebnis-Übersicht */}
      <Card className="mb-6 border-2 border-primary/20">
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div>
              <CardTitle className="text-2xl mb-2">{eintrag.disziplin}</CardTitle>
              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                {datumText && (
                  <span className="flex items-center gap-1">
                    <Calendar className="h-4 w-4" />
                    {datumText}
                  </span>
                )}
                {eintrag.standort && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-4 w-4" />
                    {eintrag.standort}
                  </span>
                )}
                {eintrag.schiessstand && (
                  <span className="flex items-center gap-1">
                    <Target className="h-4 w-4" />
                    {eintrag.schiessstand}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={eintrag.typ === 'wettkampf' ? 'default' : 'secondary'} className="text-sm">
                {eintrag.typ === 'wettkampf' ? '🏆 Wettkampf' : '🎯 Training'}
              </Badge>
              {eintrag.ausstehend && (
                <Badge variant="outline" className="text-sm bg-amber-50 text-amber-800 border-amber-300">
                  📱 noch nicht übertragen
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
        {kacheln.length > 0 && (
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
              {kacheln.map(k => (
                <div key={k.label} className="text-center">
                  <div className={`text-3xl sm:text-4xl font-bold mb-1 ${k.farbe}`}>{k.wert}</div>
                  <div className="text-sm text-muted-foreground">{k.label}</div>
                </div>
              ))}
            </div>
          </CardContent>
        )}
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Serien-Details */}
        {serien.length > 0 ? (
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5" />
                Serien-Aufschlüsselung ({serien.length} {serien.length === 1 ? 'Serie' : 'Serien'})
              </CardTitle>
              <CardDescription>
                Alle Serien mit Einzelschüssen
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {serien.map((serie, index) => {
                  const schuesse = (serie.schuesse || []).filter(s => typeof s.wert === 'number');
                  const werte = schuesse.map(s => s.wert);
                  const serienSchnitt = schuesse.length > 0
                    ? serie.summe / schuesse.length
                    : config && config.serienGroesse > 0 && serie.summe > 0 ? serie.summe / config.serienGroesse : null;
                  return (
                    <div key={serie.id || index} className="border rounded-lg p-4 bg-muted/20">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-lg font-semibold">Serie {serie.serienNummer || index + 1}</h4>
                        <div className="text-right">
                          <div className="text-2xl font-bold text-blue-600">{zahlDe(serie.summe)} Ringe</div>
                          {serienSchnitt !== null && (
                            <div className="text-sm text-muted-foreground">⌀ {zahlDe(serienSchnitt, 2)} pro Schuss</div>
                          )}
                        </div>
                      </div>

                      {schuesse.length > 0 && (
                        <div>
                          <div className="text-sm text-muted-foreground mb-2">Einzelschüsse:</div>
                          <div className="grid grid-cols-5 md:grid-cols-10 gap-2">
                            {schuesse.map((schuss, schussIndex) => (
                              <div
                                key={schussIndex}
                                className={`text-center p-2 rounded font-medium text-sm ${
                                  schuss.wert >= 10 ? 'bg-green-100 text-green-800 border-2 border-green-300' :
                                  schuss.wert >= 9 ? 'bg-blue-100 text-blue-800 border-2 border-blue-300' :
                                  schuss.wert >= 8 ? 'bg-yellow-100 text-yellow-800 border-2 border-yellow-300' :
                                  'bg-red-100 text-red-800 border-2 border-red-300'
                                }`}
                              >
                                {zahlDe(schuss.wert)}
                              </div>
                            ))}
                          </div>

                          <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                            <div className="bg-white dark:bg-card p-2 rounded">
                              <div className="text-muted-foreground">Bester Schuss</div>
                              <div className="font-bold text-green-600">{zahlDe(Math.max(...werte))}</div>
                            </div>
                            <div className="bg-white dark:bg-card p-2 rounded">
                              <div className="text-muted-foreground">Schlechtester</div>
                              <div className="font-bold text-red-600">{zahlDe(Math.min(...werte))}</div>
                            </div>
                            <div className="bg-white dark:bg-card p-2 rounded">
                              <div className="text-muted-foreground">Streuung</div>
                              <div className="font-bold">{zahlDe(Math.max(...werte) - Math.min(...werte), 1)}</div>
                            </div>
                            <div className="bg-white dark:bg-card p-2 rounded">
                              <div className="text-muted-foreground">Treffer ≥ 9</div>
                              <div className="font-bold text-green-600">
                                {werte.filter(v => v >= 9).length}/{werte.length}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Serien-Gesamtstatistik */}
                {serienMitWert.length > 0 && (
                  <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
                    <h4 className="font-semibold mb-3 text-blue-900">Serien-Gesamtstatistik</h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <div className="text-blue-700">Beste Serie</div>
                        <div className="font-bold text-green-600 text-lg">
                          {zahlDe(Math.max(...serienMitWert.map(s => s.summe)))} Ringe
                        </div>
                      </div>
                      <div>
                        <div className="text-blue-700">Schlechteste Serie</div>
                        <div className="font-bold text-red-600 text-lg">
                          {zahlDe(Math.min(...serienMitWert.map(s => s.summe)))} Ringe
                        </div>
                      </div>
                      <div>
                        <div className="text-blue-700">Durchschnitt/Serie</div>
                        <div className="font-bold text-lg">
                          {zahlDe(serienMitWert.reduce((sum, s) => sum + s.summe, 0) / serienMitWert.length, 1)}
                        </div>
                      </div>
                      <div>
                        <div className="text-blue-700">Unterschied beste/schlechteste</div>
                        <div className="font-bold text-lg">
                          {zahlDe(Math.max(...serienMitWert.map(s => s.summe)) - Math.min(...serienMitWert.map(s => s.summe)), 1)} Ringe
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Ergebnis-Details</CardTitle>
              <CardDescription>Keine Serien erfasst</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                <Target className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Für diesen Eintrag wurden keine Serien erfasst.</p>
                <p className="text-sm mt-2">Nur das Gesamtergebnis ist verfügbar.</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Zusatzinformationen */}
        <Card>
          <CardHeader>
            <CardTitle>Zusatzinformationen</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {eintrag.wetter && (
              <div>
                <div className="text-sm text-muted-foreground">Wetter</div>
                <div className="font-medium">{eintrag.wetter}</div>
              </div>
            )}
            {eintrag.munition && (
              <div>
                <div className="text-sm text-muted-foreground">Munition</div>
                <div className="font-medium">{eintrag.munition}</div>
              </div>
            )}
            {eintrag.waffe && (
              <div>
                <div className="text-sm text-muted-foreground">Waffe</div>
                <div className="font-medium">{eintrag.waffe}</div>
              </div>
            )}

            {gueltig(eintrag.createdAt) && (
              <div className={hatZusatz ? "border-t pt-4" : ""}>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Angelegt am</span>
                  <span>{format(eintrag.createdAt, 'dd.MM.yyyy HH:mm', { locale: de })}</span>
                </div>
              </div>
            )}

            {/* Leistungsanalyse */}
            {(trefferQuote8 !== null || maxPotenzial !== null) && (
              <div className="border-t pt-4">
                <div className="text-sm text-muted-foreground mb-2">Leistungsanalyse</div>
                <div className="space-y-3">
                  {trefferQuote8 !== null && (
                    <div className="flex justify-between items-center p-2 bg-green-50 rounded">
                      <span className="text-sm">Trefferquote (≥ 8 Ringe)</span>
                      <span className="font-bold text-green-700">{zahlDe(trefferQuote8, 1)} %</span>
                    </div>
                  )}
                  {maxPotenzial !== null && (
                    <div className="flex justify-between items-center p-2 bg-blue-50 rounded">
                      <span className="text-sm">Maximal möglich</span>
                      <span className="font-bold text-blue-700">{zahlDe(maxPotenzial)} Ringe</span>
                    </div>
                  )}
                  {verloreneRinge !== null && wert > 0 && (
                    <div className="flex justify-between items-center p-2 bg-orange-50 rounded">
                      <span className="text-sm">Verlorene Ringe</span>
                      <span className="font-bold text-orange-700">{zahlDe(verloreneRinge)} Ringe</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Notizen */}
      {eintrag.notizen && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Notizen</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="bg-muted p-4 rounded-lg whitespace-pre-wrap">{eintrag.notizen}</div>
          </CardContent>
        </Card>
      )}

      {/* Aktionen */}
      <div className="flex flex-wrap gap-3 mt-6">
        <Button asChild className="min-h-[44px]">
          <Link href={`${LISTE}/${eintrag.id}`}>
            <Edit className="h-4 w-4 mr-2" />
            Bearbeiten
          </Link>
        </Button>
        <Button
          variant="outline"
          onClick={handleDelete}
          disabled={isDeleting}
          className="min-h-[44px] text-red-600 hover:text-red-700"
        >
          <Trash2 className="h-4 w-4 mr-2" />
          {isDeleting ? 'Wird gelöscht …' : 'Löschen'}
        </Button>
        <Button asChild variant="outline" className="min-h-[44px]">
          <Link href={LISTE}>
            Zurück zur Übersicht
          </Link>
        </Button>
      </div>
    </div>
  );
}
