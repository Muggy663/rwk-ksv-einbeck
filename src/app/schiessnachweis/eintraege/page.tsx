"use client";

import { NurAngemeldet } from '@/components/schiessnachweis/NurAngemeldet';
import { AusstehendHinweis } from '@/components/schiessnachweis/AusstehendHinweis';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { logError, logInfo } from '@/lib/utils/secure-logger';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SchießnachweisService } from '@/lib/services/schiessnachweis-service';
import { SchießEintrag } from '@/types/schiessnachweis';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Plus, Calendar, Target, MapPin, Edit, Trash2, Eye, Filter, FilterX } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { FehlerKarte } from '@/components/ui/fehler-karte';
import { behandleLadefehler } from '@/lib/utils/verbindung';
import { ergebnisText, leseErgebnis, proSchuss, vergleichswert, zahlDe } from '@/lib/schiessnachweis/ergebnis';

type SortierArt = 'datum-desc' | 'datum-asc' | 'ergebnis-desc' | 'ergebnis-asc';
const SORTIERUNGEN: SortierArt[] = ['datum-desc', 'datum-asc', 'ergebnis-desc', 'ergebnis-asc'];
// Filter bleiben beim Zurückkehren vom Bearbeiten erhalten (nur für diese Browser-Sitzung)
const FILTER_KEY = 'rwk:schiessnachweis-eintraege-filter';

const zeit = (d: unknown): number => (d instanceof Date ? d.getTime() : new Date(d as string).getTime()) || 0;
const jahrVon = (e: SchießEintrag) => new Date(e.datum).getFullYear();
const monatVon = (e: SchießEintrag) => new Date(e.datum).getMonth();
const ringeProSchuss = (e: SchießEintrag): number => proSchuss(vergleichswert(leseErgebnis(e)), e.schussAnzahl) ?? -Infinity;

function EintraegePageInhalt() {
  const { toast } = useToast();
  const router = useRouter();
  const [einträge, setEinträge] = useState<SchießEintrag[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string>('alle');
  const [selectedMonth, setSelectedMonth] = useState<string>('alle');
  const [selectedDisziplin, setSelectedDisziplin] = useState<string>('alle');
  const [selectedTyp, setSelectedTyp] = useState<string>('alle');
  const [sortBy, setSortBy] = useState<SortierArt>('datum-desc');
  const [filterGeladen, setFilterGeladen] = useState(false);
  const loeschend = useRef<Set<string>>(new Set());

  // Gemerkte Filter lesen, dann laden (erst im Browser, damit die Hydration stimmt)
  useEffect(() => {
    try {
      const roh = sessionStorage.getItem(FILTER_KEY);
      if (roh) {
        const f = JSON.parse(roh) as Record<string, unknown>;
        if (typeof f.jahr === 'string') setSelectedYear(f.jahr);
        if (typeof f.monat === 'string') setSelectedMonth(f.monat);
        if (typeof f.disziplin === 'string') setSelectedDisziplin(f.disziplin);
        if (typeof f.typ === 'string') setSelectedTyp(f.typ);
        if (typeof f.sort === 'string' && (SORTIERUNGEN as string[]).includes(f.sort)) setSortBy(f.sort as SortierArt);
      }
    } catch { /* kein Speicher oder kaputter Inhalt: Standardfilter */ }
    setFilterGeladen(true);
    loadEinträge();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!filterGeladen) return;
    try {
      sessionStorage.setItem(FILTER_KEY, JSON.stringify({ jahr: selectedYear, monat: selectedMonth, disziplin: selectedDisziplin, typ: selectedTyp, sort: sortBy }));
    } catch { /* voll/gesperrt */ }
  }, [filterGeladen, selectedYear, selectedMonth, selectedDisziplin, selectedTyp, sortBy]);

  const loadEinträge = async () => {
    setLadeFehler(null);
    try {
      const data = await SchießnachweisService.getEinträge();
      setEinträge(data);
      logInfo('Loaded entries:', { data: data.length });
    } catch (error) {
      logError('Fehler beim Laden der Einträge:', error);
      setLadeFehler(error instanceof Error && (error as { code?: string }).code === 'auth-timeout' ? error.message : behandleLadefehler(error));
    } finally {
      setIsLoading(false);
    }
  };

  const eintragsName = (e: SchießEintrag): string => {
    const datum = e.datum instanceof Date && !isNaN(e.datum.getTime()) ? ` vom ${format(e.datum, 'dd.MM.yyyy')}` : '';
    return `${e.disziplin || 'Eintrag'}${datum} (${zahlDe(leseErgebnis(e).ganz, 0)} Ringe)`;
  };

  const handleDelete = async (eintrag: SchießEintrag) => {
    if (loeschend.current.has(eintrag.id)) return;
    if (!window.confirm(`${eintragsName(eintrag)} wirklich löschen?`)) return;
    loeschend.current.add(eintrag.id);
    // Sofort aus der Liste nehmen; bei einem Fehler kommt der Eintrag zurück
    setEinträge(prev => prev.filter(e => e.id !== eintrag.id));
    try {
      await SchießnachweisService.deleteEintrag(eintrag.id);
      toast({ title: "Eintrag gelöscht", description: "Der Eintrag wurde entfernt." });
    } catch (error) {
      logError('Fehler beim Löschen:', error);
      setEinträge(prev => (prev.some(e => e.id === eintrag.id) ? prev : [...prev, eintrag]));
      toast({
        title: "Nicht gelöscht",
        description: error instanceof Error && error.message ? error.message : 'Der Eintrag konnte nicht gelöscht werden. Bitte versuche es erneut.',
        variant: "destructive",
        duration: 9000
      });
    } finally {
      loeschend.current.delete(eintrag.id);
    }
  };

  const availableYears = useMemo(
    () => [...new Set(einträge.map(jahrVon))].filter(j => !isNaN(j)).sort((a, b) => b - a),
    [einträge]
  );

  const monateImJahr = (jahr: string): number[] => {
    if (jahr === 'alle') return [];
    return [...new Set(einträge.filter(e => jahrVon(e) === parseInt(jahr)).map(monatVon))].sort((a, b) => b - a);
  };
  const disziplinenImJahr = (jahr: string): string[] => {
    const basis = jahr === 'alle' ? einträge : einträge.filter(e => jahrVon(e) === parseInt(jahr));
    return [...new Set(basis.map(e => e.disziplin).filter(Boolean))].sort();
  };

  const availableMonths = useMemo(() => monateImJahr(selectedYear), [einträge, selectedYear]); // eslint-disable-line react-hooks/exhaustive-deps
  const availableDisziplinen = useMemo(() => disziplinenImJahr(selectedYear), [einträge, selectedYear]); // eslint-disable-line react-hooks/exhaustive-deps

  // Gemerkte oder durch Löschen/Neuladen ungültig gewordene Filter zurücksetzen
  useEffect(() => {
    if (isLoading || ladeFehler) return;
    if (selectedYear !== 'alle' && !availableYears.includes(parseInt(selectedYear))) {
      setSelectedYear('alle');
      setSelectedMonth('alle');
      return;
    }
    if (selectedMonth !== 'alle' && !availableMonths.includes(parseInt(selectedMonth))) setSelectedMonth('alle');
    if (selectedDisziplin !== 'alle' && !availableDisziplinen.includes(selectedDisziplin)) setSelectedDisziplin('alle');
  }, [isLoading, ladeFehler, availableYears, availableMonths, availableDisziplinen, selectedYear, selectedMonth, selectedDisziplin]);

  const aendereJahr = (jahr: string) => {
    setSelectedYear(jahr);
    // Monat und Disziplin nur zurücksetzen, wenn es sie im neuen Jahr nicht gibt
    if (jahr === 'alle' || (selectedMonth !== 'alle' && !monateImJahr(jahr).includes(parseInt(selectedMonth)))) setSelectedMonth('alle');
    if (selectedDisziplin !== 'alle' && !disziplinenImJahr(jahr).includes(selectedDisziplin)) setSelectedDisziplin('alle');
  };

  const filterAktiv = selectedYear !== 'alle' || selectedMonth !== 'alle' || selectedDisziplin !== 'alle' || selectedTyp !== 'alle';
  const filterZuruecksetzen = () => {
    setSelectedYear('alle');
    setSelectedMonth('alle');
    setSelectedDisziplin('alle');
    setSelectedTyp('alle');
  };

  const filteredEinträge = useMemo(() => {
    let result = [...einträge];
    if (selectedYear !== 'alle') result = result.filter(e => jahrVon(e) === parseInt(selectedYear));
    if (selectedMonth !== 'alle') result = result.filter(e => monatVon(e) === parseInt(selectedMonth));
    if (selectedDisziplin !== 'alle') result = result.filter(e => e.disziplin === selectedDisziplin);
    if (selectedTyp !== 'alle') result = result.filter(e => e.typ === selectedTyp);

    // Ergebnis-Sortierung nach Ringen pro Schuss (40 und 60 Schuss sind sonst nicht vergleichbar)
    const proSchussWerte = new Map(result.map(e => [e.id, ringeProSchuss(e)]));
    result.sort((a, b) => {
      let vergleich = 0;
      switch (sortBy) {
        case 'datum-desc': vergleich = zeit(b.datum) - zeit(a.datum); break;
        case 'datum-asc': vergleich = zeit(a.datum) - zeit(b.datum); break;
        case 'ergebnis-desc': vergleich = (proSchussWerte.get(b.id) ?? -Infinity) - (proSchussWerte.get(a.id) ?? -Infinity); break;
        case 'ergebnis-asc': vergleich = (proSchussWerte.get(a.id) ?? -Infinity) - (proSchussWerte.get(b.id) ?? -Infinity); break;
      }
      if (!Number.isFinite(vergleich) || vergleich === 0) vergleich = zeit(b.createdAt) - zeit(a.createdAt);
      return vergleich;
    });
    return result;
  }, [einträge, selectedYear, selectedMonth, selectedDisziplin, selectedTyp, sortBy]);

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-4xl">
      <div className="mb-6">
        <Button asChild variant="ghost" className="mb-4 min-h-[44px]">
          <Link href="/schiessnachweis">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Zurück zum Schießnachweis
          </Link>
        </Button>

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Alle Einträge</h1>
            <p className="text-muted-foreground">
              {filteredEinträge.length} von {einträge.length} Einträgen
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 sm:gap-2">
            <Button asChild className="w-full sm:w-auto">
              <Link href="/schiessnachweis/neuer-eintrag">
                <Plus className="h-4 w-4 mr-2" />
                Neuer Eintrag
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {availableYears.length > 0 && (
        <div className="mb-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Select value={selectedYear} onValueChange={aendereJahr}>
              <SelectTrigger className="w-32">
                <SelectValue placeholder="Jahr" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="alle">Alle Jahre</SelectItem>
                {availableYears.map(year => (
                  <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {selectedYear !== 'alle' && availableMonths.length > 0 && (
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="w-36">
                  <SelectValue placeholder="Monat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alle">Alle Monate</SelectItem>
                  {availableMonths.map(month => (
                    <SelectItem key={month} value={month.toString()}>
                      {new Date(2026, month).toLocaleString('de-DE', { month: 'long' })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {(availableDisziplinen.length > 1 || selectedDisziplin !== 'alle') && (
              <Select value={selectedDisziplin} onValueChange={setSelectedDisziplin}>
                <SelectTrigger className="w-44">
                  <SelectValue placeholder="Disziplin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alle">Alle Disziplinen</SelectItem>
                  {availableDisziplinen.map(d => (
                    <SelectItem key={d} value={d}>{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={selectedTyp} onValueChange={setSelectedTyp}>
              <SelectTrigger className="w-32">
                <SelectValue placeholder="Typ" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="alle">Alle</SelectItem>
                <SelectItem value="training">Training</SelectItem>
                <SelectItem value="wettkampf">Wettkampf</SelectItem>
              </SelectContent>
            </Select>

            {filterAktiv && (
              <Button type="button" variant="ghost" size="sm" className="min-h-[44px]" onClick={filterZuruecksetzen}>
                <FilterX className="h-4 w-4 mr-1" />
                Filter zurücksetzen
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Sortierung:</span>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortierArt)}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="datum-desc">Neueste zuerst</SelectItem>
                <SelectItem value="datum-asc">Älteste zuerst</SelectItem>
                <SelectItem value="ergebnis-desc">Beste zuerst (Ringe/Schuss)</SelectItem>
                <SelectItem value="ergebnis-asc">Schlechteste zuerst (Ringe/Schuss)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      <AusstehendHinweis beiUebertragen={loadEinträge} />

      {isLoading ? (
        <div className="text-center py-8">
          <p>Lade Einträge...</p>
        </div>
      ) : ladeFehler ? (
        <FehlerKarte
          titel="Einträge konnten nicht geladen werden"
          meldung={ladeFehler}
          onRetry={() => { setIsLoading(true); loadEinträge(); }}
        />
      ) : einträge.length === 0 ? (
        <Card>
          <CardContent className="text-center py-8">
            <Target className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">Noch keine Einträge</h3>
            <p className="text-muted-foreground mb-4">
              Erstelle deinen ersten Schießnachweis-Eintrag
            </p>
            <Button asChild>
              <Link href="/schiessnachweis/neuer-eintrag">
                <Plus className="h-4 w-4 mr-2" />
                Ersten Eintrag erstellen
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : filteredEinträge.length === 0 ? (
        <Card>
          <CardContent className="text-center py-8">
            <FilterX className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">Keine Einträge für diese Filter</h3>
            <p className="text-muted-foreground mb-4">
              Es gibt {einträge.length} {einträge.length === 1 ? 'Eintrag' : 'Einträge'}, aber keiner passt zu deiner Auswahl.
            </p>
            <Button onClick={filterZuruecksetzen} className="min-h-[44px]">
              Filter zurücksetzen
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredEinträge.map((eintrag) => {
            const w = leseErgebnis(eintrag);
            const schnitt = proSchuss(vergleichswert(w), eintrag.schussAnzahl);
            const datumOk = eintrag.datum instanceof Date && !isNaN(eintrag.datum.getTime());
            const detailsPfad = `/schiessnachweis/eintraege/${eintrag.id}/details`;
            return (
              <Card
                key={eintrag.id}
                className="hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => router.push(detailsPfad)}
              >
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-lg">{eintrag.disziplin}</CardTitle>
                        <CardDescription className="flex items-center gap-4 mt-1">
                          {datumOk && (
                            <span className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" />
                              {format(eintrag.datum, 'dd.MM.yyyy', { locale: de })}
                            </span>
                          )}
                          {eintrag.standort && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-4 w-4" />
                              {eintrag.standort}
                            </span>
                          )}
                        </CardDescription>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={eintrag.typ === 'wettkampf' ? 'default' : 'secondary'}>
                        {eintrag.typ === 'wettkampf' ? '🏆 Wettkampf' : '🎯 Training'}
                      </Badge>
                      {eintrag.ausstehend && (
                        <Badge variant="outline" className="text-xs bg-amber-50 text-amber-800 border-amber-300">
                          📱 noch nicht übertragen
                        </Badge>
                      )}
                      {eintrag.serien && eintrag.serien.length > 0 && (
                        <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">
                          📊 {eintrag.serien.length} {eintrag.serien.length === 1 ? 'Serie' : 'Serien'}
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div>
                      <div className="text-sm text-muted-foreground">Schüsse</div>
                      <div className="font-semibold">{eintrag.schussAnzahl > 0 ? eintrag.schussAnzahl : '–'}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Ergebnis</div>
                      <div className="font-semibold text-blue-600">{w.ganz > 0 ? ergebnisText(w) : '–'}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">⌀ pro Schuss</div>
                      <div className="font-semibold">{schnitt !== null && w.ganz > 0 ? zahlDe(schnitt, 2) : '–'}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Schießstand</div>
                      <div className="font-semibold">{eintrag.schiessstand || '–'}</div>
                    </div>
                  </div>

                  {eintrag.notizen && (
                    <div className="mb-4">
                      <div className="text-sm text-muted-foreground mb-1">Notizen</div>
                      <div className="text-sm bg-muted p-2 rounded">{eintrag.notizen}</div>
                    </div>
                  )}

                  {/* Kompakte Aktionen; Tippen auf die Karte öffnet die Details */}
                  <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button asChild variant="outline" size="icon" className="h-11 w-11">
                      <Link href={detailsPfad} aria-label={`Details zu ${eintragsName(eintrag)} ansehen`}>
                        <Eye className="h-5 w-5" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="icon" className="h-11 w-11">
                      <Link href={`/schiessnachweis/eintraege/${eintrag.id}`} aria-label={`${eintragsName(eintrag)} bearbeiten`}>
                        <Edit className="h-5 w-5" />
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleDelete(eintrag)}
                      aria-label={`${eintragsName(eintrag)} löschen`}
                      className="h-11 w-11 text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-5 w-5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function EintraegePage() {
  return (
    <NurAngemeldet zielPfad="/schiessnachweis/eintraege">
      <EintraegePageInhalt />
    </NurAngemeldet>
  );
}
