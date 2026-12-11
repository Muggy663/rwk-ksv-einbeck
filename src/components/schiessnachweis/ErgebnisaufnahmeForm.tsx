"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2 } from "lucide-react";
import { ZehnerSerie, Schuss, getDisziplinConfig } from "@/types/schiessnachweis";
import { ausSerien, leseEingabe, runde1, zahlDe } from "@/lib/schiessnachweis/ergebnis";

interface ErgebnisaufnahmeFormProps {
  // Bewusst als string: SchießEintrag.disziplin ist string; getDisziplinConfig
  // verträgt beliebige Werte (liefert undefined bei unbekannter Disziplin).
  disziplin: string;
  /** Wird nur nach Änderungen durch die Person aufgerufen (nicht beim Öffnen/Laden). */
  onSerienChange: (serien: ZehnerSerie[]) => void;
  initialSerien?: ZehnerSerie[];
  schussAnzahl?: number;
}

const neueId = (suffix: number) => `serie-${Date.now()}-${Math.random().toString(36).slice(2, 11)}-${suffix}`;
const leererSchuss = (i: number): Schuss => ({ nummer: i + 1, wert: 0, ring: 0, zehntel: 0 });
const leereSerie = (nr: number, groesse: number): ZehnerSerie => ({
  id: neueId(nr),
  serienNummer: nr,
  schuesse: Array.from({ length: groesse }, (_, i) => leererSchuss(i)),
  summe: 0,
});
/** Zahl als Text mit Komma für Eingabefelder (leer bei 0). */
const alsText = (v: number): string => (v > 0 ? String(runde1(v)).replace('.', ',') : '');
/** Kopie der Serien (tief genug, damit nichts am Original verändert wird). */
const kopiere = (serien: ZehnerSerie[]): ZehnerSerie[] => serien.map(s => ({ ...s, schuesse: s.schuesse.map(x => ({ ...x })) }));

export function ErgebnisaufnahmeForm({ disziplin, onSerienChange, initialSerien = [], schussAnzahl }: ErgebnisaufnahmeFormProps) {
  const disziplinConfig = getDisziplinConfig(disziplin);
  const [serien, setSerien] = useState<ZehnerSerie[]>(() => kopiere(initialSerien));
  const [activeSerieIndex, setActiveSerieIndex] = useState<number>(0);
  const [eingabeModus, setEingabeModus] = useState<'einzelschuss' | 'seriensumme'>('einzelschuss');
  // Rohtext je Feld, damit "0," oder "9," beim Tippen stehen bleiben
  const [roh, setRoh] = useState<Record<string, string>>({});
  const startVersucht = useRef(initialSerien.length > 0);

  // Beim ersten Öffnen ohne vorhandene Serien: die nötigen leeren Serien anlegen (meldet nichts nach oben)
  useEffect(() => {
    if (startVersucht.current || !disziplinConfig) return;
    startVersucht.current = true;
    const anzahl = schussAnzahl && schussAnzahl > 0 ? Math.ceil(schussAnzahl / disziplinConfig.serienGroesse) : 1;
    setSerien(Array.from({ length: Math.min(anzahl, 30) }, (_, i) => leereSerie(i + 1, disziplinConfig.serienGroesse)));
    setActiveSerieIndex(0);
  }, [disziplinConfig, schussAnzahl]);

  const aendere = (neu: ZehnerSerie[]) => {
    setSerien(neu);
    onSerienChange(neu);
  };

  if (!disziplinConfig) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <p className="text-muted-foreground">Bitte wähle zuerst eine Disziplin aus.</p>
        </CardContent>
      </Card>
    );
  }

  const zehntelModus = !!disziplinConfig.kommastellen;
  const maxSchuss = disziplinConfig.maxRinge + (zehntelModus ? 0.9 : 0);
  const maxSumme = runde1(maxSchuss * disziplinConfig.serienGroesse);
  const aktiveIndex = Math.min(activeSerieIndex, Math.max(serien.length - 1, 0));
  const aktiveSerie: ZehnerSerie | undefined = serien[aktiveIndex];
  // Zehntel-Disziplinen nur mit Einzelschüssen: Die ganzen Ringe sind die Summe der ganzen Ringe je Schuss
  // (10,5 zählt 10) und lassen sich aus einer Zehntel-Summe nicht berechnen.
  const modus = zehntelModus ? 'einzelschuss' : eingabeModus;

  /** Schussliste einer Serie mit leeren Feldern aufgefüllt (Seriensumme-Serien haben keine Schüsse gespeichert). */
  const schuesseVon = (serie: ZehnerSerie): Schuss[] =>
    serie.schuesse.length >= disziplinConfig.serienGroesse
      ? serie.schuesse
      : Array.from({ length: disziplinConfig.serienGroesse }, (_, i) => serie.schuesse[i] ?? leererSchuss(i));

  const addSerie = () => {
    const neu = [...kopiere(serien), leereSerie(serien.length + 1, disziplinConfig.serienGroesse)];
    aendere(neu);
    setActiveSerieIndex(neu.length - 1);
  };

  const entferneSerie = (index: number) => {
    const rest = kopiere(serien).filter((_, i) => i !== index).map((s, i) => ({ ...s, serienNummer: i + 1 }));
    aendere(rest);
    setActiveSerieIndex(Math.max(0, Math.min(index, rest.length - 1)));
  };

  const updateSchuss = (serieIndex: number, schussIndex: number, text: string) => {
    // Erlaubt: Ziffern, bei Zehntel-Disziplinen ein Komma/Punkt und eine Nachkommastelle
    const muster = zehntelModus ? /^\d{0,2}([.,]\d?)?$/ : /^\d{0,2}$/;
    if (!muster.test(text)) return;
    const serie = serien[serieIndex];
    if (!serie) return;
    const parsed = text === '' ? 0 : (leseEingabe(text) ?? 0);
    const wert = Math.max(0, Math.min(maxSchuss, zehntelModus ? runde1(parsed) : Math.floor(parsed)));
    const rawText = parsed > maxSchuss ? alsText(wert) : text;
    const ring = Math.floor(wert);
    const schuesse = schuesseVon(serie).map((s, i) =>
      i === schussIndex ? { ...s, wert, ring, zehntel: runde1(wert - ring) } : { ...s }
    );
    const summe = runde1(schuesse.reduce((sum, s) => sum + (s.wert || 0), 0));
    setRoh(prev => ({ ...prev, [`${serie.id}:${schussIndex}`]: rawText }));
    aendere(serien.map((s, i) => (i === serieIndex ? { ...s, schuesse, summe } : { ...s, schuesse: s.schuesse.map(x => ({ ...x })) })));
  };

  const updateSeriensumme = (serieIndex: number, text: string) => {
    const muster = zehntelModus ? /^\d{0,3}([.,]\d?)?$/ : /^\d{0,3}$/;
    if (!muster.test(text)) return;
    const serie = serien[serieIndex];
    if (!serie) return;
    const parsed = text === '' ? 0 : (leseEingabe(text) ?? 0);
    const summe = Math.max(0, Math.min(maxSumme, zehntelModus ? runde1(parsed) : Math.floor(parsed)));
    const rawText = parsed > maxSumme ? alsText(summe) : text;
    setRoh(prev => ({ ...prev, [`${serie.id}:summe`]: rawText }));
    // Nur die Summe wird gespeichert; Einzelschüsse dieser Serie entfallen erst jetzt, durch die Eingabe
    aendere(serien.map((s, i) => (i === serieIndex ? { ...s, schuesse: [], summe } : { ...s, schuesse: s.schuesse.map(x => ({ ...x })) })));
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <div className="w-3 h-3 bg-primary rounded-full flex-shrink-0"></div>
            Ergebnisaufnahme: {disziplin}
          </CardTitle>
          <CardDescription>
            {disziplinConfig.serienGroesse} Schuss pro Serie • Max. {disziplinConfig.maxRinge} Ringe
            {zehntelModus && " • Zehntel möglich (z. B. 10,8)"}
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="flex flex-wrap gap-2">
        {serien.map((serie, index) => (
          <Button
            key={serie.id}
            type="button"
            variant={aktiveIndex === index ? "default" : "outline"}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setActiveSerieIndex(index);
            }}
            className="flex flex-col items-center gap-0.5 h-auto min-h-[44px] py-2 px-4 min-w-[96px]"
          >
            <span className="text-sm font-medium">Serie {serie.serienNummer}</span>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold">{zahlDe(serie.summe, zehntelModus ? 1 : undefined)}</span>
              <span className="opacity-70">({(ausSerien([serie])?.ganz ?? 0) > 0 ? zahlDe(ausSerien([serie])!.ganz, 0) : '–'})</span>
            </div>
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            addSerie();
          }}
          className="h-auto min-h-[44px] py-2 px-4"
        >
          <Plus className="h-4 w-4 mr-2" />
          Serie hinzufügen
        </Button>
      </div>

      {serien.length === 0 && (
        <p className="text-sm text-muted-foreground">Keine Serien vorhanden. Tippe auf „Serie hinzufügen“.</p>
      )}

      {aktiveSerie && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">Serie {aktiveSerie.serienNummer}</CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-[44px] text-red-600 hover:text-red-700"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  entferneSerie(aktiveIndex);
                }}
                aria-label={`Serie ${aktiveSerie.serienNummer} entfernen`}
              >
                <Trash2 className="h-4 w-4 mr-1" />
                Entfernen
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {!zehntelModus && (
            <div className="space-y-3 mb-4">
              <Label className="text-sm font-medium">Eingabe-Modus:</Label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  type="button"
                  variant={eingabeModus === 'einzelschuss' ? 'default' : 'outline'}
                  onClick={() => setEingabeModus('einzelschuss')}
                  className="w-full sm:w-auto min-h-[44px]"
                >
                  Einzelschuss
                </Button>
                <Button
                  type="button"
                  variant={eingabeModus === 'seriensumme' ? 'default' : 'outline'}
                  onClick={() => setEingabeModus('seriensumme')}
                  className="w-full sm:w-auto min-h-[44px]"
                >
                  Seriensumme
                </Button>
              </div>
            </div>
            )}

            {modus === 'einzelschuss' ? (
              <div className="space-y-3">
                {aktiveSerie.schuesse.length === 0 && aktiveSerie.summe > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Für diese Serie ist nur die Summe {zahlDe(aktiveSerie.summe, zehntelModus ? 1 : undefined)} erfasst. Sobald du einen Schuss einträgst, zählen die Einzelschüsse statt der Summe.
                    {zehntelModus && !Number.isInteger(aktiveSerie.summe) && ' Die ganzen Ringe lassen sich aus der Zehntel-Summe nicht berechnen, bitte trag die Einzelschüsse ein.'}
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {schuesseVon(aktiveSerie).map((schuss, schussIndex) => {
                    const key = `${aktiveSerie.id}:${schussIndex}`;
                    const wert = roh[key] ?? alsText(schuss.wert);
                    return (
                      <div key={`${schuss.nummer}-${schussIndex}`} className="space-y-2 p-3 border rounded-lg bg-card">
                        <Label htmlFor={`schuss-${key}`} className="text-sm text-center block font-semibold">
                          Schuss {schuss.nummer}
                        </Label>
                        <Input
                          id={`schuss-${key}`}
                          type="text"
                          inputMode={zehntelModus ? "decimal" : "numeric"}
                          autoComplete="off"
                          value={wert}
                          onChange={(e) => updateSchuss(aktiveIndex, schussIndex, e.target.value)}
                          className="text-center font-mono text-base md:text-base h-11"
                          placeholder={zehntelModus ? "z. B. 10,8" : "0"}
                        />
                        {zehntelModus && (
                          <div className="text-center text-xs text-muted-foreground bg-muted/20 p-1.5 rounded">
                            Ring <span className="font-semibold text-blue-600">{schuss.ring || 0}</span>
                            {" · "}Zehntel <span className="font-semibold text-green-600">{zahlDe(schuss.zehntel || 0, 1)}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mb-2 space-y-2">
                <Label htmlFor="seriensumme" className="text-sm font-medium block">
                  Seriensumme eingeben
                </Label>
                <div className="max-w-xs">
                  <Input
                    id="seriensumme"
                    type="text"
                    inputMode={zehntelModus ? "decimal" : "numeric"}
                    autoComplete="off"
                    value={roh[`${aktiveSerie.id}:summe`] ?? alsText(aktiveSerie.summe)}
                    onChange={(e) => updateSeriensumme(aktiveIndex, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                      }
                    }}
                    placeholder={`Max. ${zahlDe(maxSumme, zehntelModus ? 1 : 0)}`}
                    className="text-center font-mono text-base md:text-base h-11"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Nur die Summe dieser Serie wird gespeichert; eingetragene Einzelschüsse dieser Serie werden dadurch ersetzt.
                  {aktiveSerie.summe > 0 && (
                    <span className="block mt-1">
                      Durchschnitt: {zahlDe(aktiveSerie.summe / disziplinConfig.serienGroesse, 2)} Ringe/Schuss
                    </span>
                  )}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
