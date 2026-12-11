"use client";

import { useState, useEffect, useRef } from "react";
import { logError, logDebug } from '@/lib/utils/secure-logger';
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { ArrowLeft, Save, Camera, Hash, List, ChevronRight, ChevronLeft, MapPin, FileText } from "lucide-react";
import Link from "next/link";
import { SchießnachweisService } from "@/lib/services/schiessnachweis-service";
import { KATEGORIEN, getDisziplinenByKategorie, getDisziplinConfig, WETTKAMPF_TYPEN, BELIEBTE_SCHIESSSTAENDE, ZehnerSerie } from "@/types/schiessnachweis";
import { useToast } from "@/hooks/use-toast";
import { speicherLesen, speicherSchreiben } from "@/lib/utils/safe-storage";
import { ausSerien, leseEingabe, pruefeErgebnis, schreibeErgebnis, zahlDe, type ErgebnisWerte } from "@/lib/schiessnachweis/ergebnis";
import { datumAusEingabe, heuteSchluessel } from "@/lib/schiessnachweis/datum";
import { ErgebnisaufnahmeForm } from "@/components/schiessnachweis/ErgebnisaufnahmeForm";
import { ScheibenScanner } from "@/components/schiessnachweis/ScheibenScanner";
import { DigitalAnlageImport } from "@/components/schiessnachweis/DigitalAnlageImport";
import { auth } from "@/lib/firebase/config";

// Zuletzt benutzte Angaben (auf diesem Gerät), damit sie beim nächsten Eintrag schon ausgefüllt sind
// Je Nutzer getrennt, damit auf einem geteilten Gerät niemand die Angaben eines anderen sieht
const LETZTE_KEY = "rwk:schiessnachweis-letzte";
const letzteKey = (uid: string) => `${LETZTE_KEY}:${uid}`;
type LetzteAngaben = Partial<Record<"typ" | "kategorie" | "disziplin" | "schussAnzahl" | "standort" | "waffe" | "munition", string>>;

// Entwurf für diese Browser-Sitzung: iOS schließt den Tab manchmal, während die Kamera offen ist,
// und lädt ihn danach neu. Dann sind Eingaben und die feste Eintrags-Kennung noch da (kein Doppel).
const ENTWURF_KEY = "rwk:schiessnachweis-entwurf";
const ENTWURF_MAX_MS = 30 * 60 * 1000; // nur kurz: gedacht für das Neuladen nach der Kamera, nicht für alte Reste
const entwurfKey = (uid: string) => `${ENTWURF_KEY}:${uid}`;
/** Alte, nicht nutzerbezogene Schlüssel (bis 3.4.4): gemerkte Angaben dem jetzigen Nutzer geben, Entwurf verwerfen. */
function alteSchluesselUmziehen(uid: string): void {
  try { sessionStorage.removeItem(ENTWURF_KEY); } catch { /* egal */ }
  try {
    const alt = localStorage.getItem(LETZTE_KEY);
    if (alt !== null) {
      if (localStorage.getItem(letzteKey(uid)) === null) localStorage.setItem(letzteKey(uid), alt);
      localStorage.removeItem(LETZTE_KEY);
    }
  } catch { /* egal */ }
}
function entwurfLesen(uid: string): any | null {
  try {
    const roh = sessionStorage.getItem(entwurfKey(uid));
    if (!roh) return null;
    const e = JSON.parse(roh);
    if (!e || typeof e.gespeichertAm !== 'number' || Date.now() - e.gespeichertAm > ENTWURF_MAX_MS) return null;
    return e;
  } catch { return null; }
}
function entwurfSchreiben(uid: string, e: unknown): void {
  try { sessionStorage.setItem(entwurfKey(uid), JSON.stringify(e)); } catch { /* voll/gesperrt */ }
}
function entwurfLoeschen(uid: string): void {
  try { sessionStorage.removeItem(entwurfKey(uid)); } catch { /* egal */ }
}


type WizardStep = 'disziplin' | 'methode' | 'ergebnis' | 'details';
type InputMethod = 'schnell' | 'serien' | 'foto' | 'digital';

export function NeuerEintragContent() {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState<WizardStep>('disziplin');
  const [inputMethod, setInputMethod] = useState<InputMethod>('schnell');
  const inputMethodRef = useRef<InputMethod>('schnell');
  inputMethodRef.current = inputMethod;
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Eine ID je Formular: tippt man nach einem Fehler erneut auf Speichern, entsteht kein Doppel
  const eintragsId = useRef(SchießnachweisService.neueId());
  const speichertGerade = useRef(false);

  // Übersicht vorab laden: Nach dem Speichern muss bei schwachem Netz nichts mehr nachgeladen werden
  // (scheiterte das, lud Safari die Seite komplett neu: "Seite kann nicht geöffnet werden")
  useEffect(() => { router.prefetch('/schiessnachweis'); }, [router]);

  const [formData, setFormData] = useState({
    datum: heuteSchluessel(),
    typ: 'training' as string,
    kategorie: '',
    disziplin: '',
    schussAnzahl: '',
    ergebnis: '',
    ergebnisGanzeRinge: '',
    standort: '',
    notizen: '',
    wetter: '',
    waffe: '',
    munition: '',
  });

  const [serien, setSerien] = useState<ZehnerSerie[]>([]);
  const [berechneteErgebnisse, setBerechneteErgebnisse] = useState<{
    mitZehntel: number;
    ohneZehntel: number;
  } | null>(null);
  const [availableDisziplinen, setAvailableDisziplinen] = useState<string[]>([]);
  const [vorbelegt, setVorbelegt] = useState(false);

  const entwurfGeladen = useRef(false);
  // Die Seite ist nur angemeldet erreichbar (NurAngemeldet), der Nutzer steht also schon fest
  const uid = useRef(auth.currentUser?.uid ?? 'unbekannt');
  useEffect(() => {
    alteSchluesselUmziehen(uid.current);
    const entwurf = entwurfLesen(uid.current);
    if (entwurf?.formData) {
      if (typeof entwurf.eintragsId === 'string') eintragsId.current = entwurf.eintragsId;
      setFormData(prev => ({ ...prev, ...entwurf.formData }));
      if (Array.isArray(entwurf.serien)) setSerien(entwurf.serien);
      if (entwurf.berechneteErgebnisse) setBerechneteErgebnisse(entwurf.berechneteErgebnisse);
      if (entwurf.inputMethod) setInputMethod(entwurf.inputMethod);
      if (entwurf.step) setStep(entwurf.step);
      entwurfGeladen.current = true;
      toast({ title: "Eingabe wiederhergestellt", description: "Deine angefangene Eingabe ist noch da." });
      return;
    }
    entwurfGeladen.current = true;
    try {
      const letzte = JSON.parse(speicherLesen(letzteKey(uid.current)) || '{}') as LetzteAngaben;
      if (letzte.kategorie && KATEGORIEN.includes(letzte.kategorie as any)) {
        setFormData(prev => ({ ...prev, ...letzte, standort: letzte.standort || '', waffe: letzte.waffe || '', munition: letzte.munition || '' }));
        setVorbelegt(!!letzte.disziplin);
      }
    } catch { /* nichts gemerkt */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Entwurf laufend sichern (erst nach dem Wiederherstellen, sonst überschreibt der Leerzustand ihn)
  useEffect(() => {
    if (!entwurfGeladen.current) return;
    if (step === 'disziplin' && !formData.disziplin) return;
    entwurfSchreiben(uid.current, { gespeichertAm: Date.now(), eintragsId: eintragsId.current, formData, serien, berechneteErgebnisse, inputMethod, step });
  }, [formData, serien, berechneteErgebnisse, inputMethod, step]);

  // Disziplinen laden wenn Kategorie gewählt
  useEffect(() => {
    if (formData.kategorie) {
      const disziplinen = getDisziplinenByKategorie(formData.kategorie);
      setAvailableDisziplinen(disziplinen.map(d => d.name));
      // Nur leeren, wenn die (z. B. gemerkte) Disziplin nicht zur Kategorie gehört
      setFormData(prev => disziplinen.some(d => d.name === prev.disziplin) ? prev : ({ ...prev, disziplin: '' }));
    }
  }, [formData.kategorie]);

  // Schussanzahl automatisch setzen (erste verfügbare Schussanzahl als Default)
  const letzteDisziplin = useRef<string | null>(null);
  useEffect(() => {
    if (formData.disziplin) {
      const config = getDisziplinConfig(formData.disziplin);
      const echterWechsel = letzteDisziplin.current !== null && letzteDisziplin.current !== formData.disziplin;
      if (config?.schussAnzahl && config.schussAnzahl.length > 0) {
        setFormData(prev => {
          // Eigene Schusszahl behalten, außer die Disziplin wurde wirklich gewechselt oder es gibt noch keine
          if (prev.schussAnzahl && Number(prev.schussAnzahl) > 0 && (!echterWechsel || config.schussAnzahl.map(String).includes(prev.schussAnzahl))) return prev;
          return { ...prev, schussAnzahl: config.schussAnzahl[0].toString() };
        });
      }
    }
    letzteDisziplin.current = formData.disziplin || letzteDisziplin.current;
  }, [formData.disziplin]);

  // Serien-Berechnung: jede Serie zählt mit ihren Einzelschüssen oder (falls nur Summe erfasst) mit der Summe.
  // Bisher wurde eine zweite Serie, die nur als Summe erfasst war, nicht mitgezählt.
  useEffect(() => {
    const w = ausSerien(serien);
    if (w) {
      setBerechneteErgebnisse({ mitZehntel: w.zehntel ?? w.ganz, ohneZehntel: w.ganz });
      setFormData(prev => ({ ...prev, ergebnis: w.zehntel !== null ? String(w.zehntel) : '', ergebnisGanzeRinge: w.ganz > 0 ? String(w.ganz) : '' }));
    } else {
      setBerechneteErgebnisse(null);
      // Alle Schüsse wieder gelöscht: kein altes Ergebnis stehen lassen (sonst würde es gespeichert).
      // In der Schnelleingabe gibt es keine Serien, dort bleibt die getippte Zahl.
      if (inputMethodRef.current !== 'schnell') setFormData(prev => (prev.ergebnis || prev.ergebnisGanzeRinge ? { ...prev, ergebnis: '', ergebnisGanzeRinge: '' } : prev));
    }
  }, [serien]);

  // Eingabeart wählen; nur bei einem WECHSEL wird ein vorhandenes Ergebnis verworfen
  const waehleMethode = (m: InputMethod) => {
    if (m !== inputMethod) {
      setSerien([]);
      setBerechneteErgebnisse(null);
      setFormData(prev => ({ ...prev, ergebnis: '', ergebnisGanzeRinge: '' }));
    }
    setInputMethod(m);
    setStep('ergebnis');
  };

  const handleSubmit = async () => {
    if (!formData.disziplin || !formData.schussAnzahl || (!formData.ergebnisGanzeRinge && !berechneteErgebnisse)) {
      toast({ title: "Pflichtfelder fehlen", description: "Disziplin, Schussanzahl und Ergebnis sind erforderlich.", variant: "destructive" });
      return;
    }

    if (!formData.datum || isNaN(new Date(formData.datum).getTime())) {
      toast({ title: "Datum fehlt", description: "Bitte ein Datum auswählen.", variant: "destructive" });
      return;
    }
    const werte: ErgebnisWerte = berechneteErgebnisse
      ? { ganz: berechneteErgebnisse.ohneZehntel, zehntel: berechneteErgebnisse.mitZehntel > berechneteErgebnisse.ohneZehntel ? berechneteErgebnisse.mitZehntel : null }
      : { ganz: leseEingabe(formData.ergebnisGanzeRinge) ?? 0, zehntel: leseEingabe(formData.ergebnis) };
    const fehlerText = pruefeErgebnis(werte, parseInt(formData.schussAnzahl), getDisziplinConfig(formData.disziplin)?.kommastellen ? 10.9 : 10);
    if (fehlerText) {
      toast({ title: "Ergebnis prüfen", description: fehlerText, variant: "destructive" });
      return;
    }
    const ganzeRinge = werte.ganz;
    const datum = datumAusEingabe(formData.datum);
    if (!datum) {
      toast({ title: "Datum fehlt", description: "Bitte ein Datum auswählen.", variant: "destructive" });
      return;
    }

    if (speichertGerade.current) return; // Doppeltipp
    speichertGerade.current = true;
    setIsSubmitting(true);
    try {
      const result = await SchießnachweisService.saveEintrag({
        datum,
        typ: formData.typ as any,
        disziplin: formData.disziplin,
        schussAnzahl: parseInt(formData.schussAnzahl),
        ...schreibeErgebnis(werte),
        standort: (formData.standort && formData.standort !== '__custom__') ? formData.standort : '',
        notizen: formData.notizen || undefined,
        wetter: formData.wetter || undefined,
        waffe: formData.waffe || undefined,
        munition: formData.munition || undefined,
        serien: serien.length > 0 ? serien : undefined,
      }, eintragsId.current);
      logDebug('✅ Ergebnis gespeichert:', { id: result.eintrag.id, uebertragen: result.uebertragen });
      const merken: LetzteAngaben = {
        typ: formData.typ, kategorie: formData.kategorie, disziplin: formData.disziplin, schussAnzahl: formData.schussAnzahl,
        standort: formData.standort === '__custom__' ? '' : formData.standort, waffe: formData.waffe, munition: formData.munition,
      };
      speicherSchreiben(letzteKey(uid.current), JSON.stringify(merken));
      entwurfLoeschen(uid.current);
      if (result.uebertragen) {
        toast({ title: "✅ Gespeichert", description: `${ganzeRinge} Ringe erfolgreich eingetragen.` });
      } else {
        toast({
          title: "📱 Auf dem Gerät gesichert",
          description: `${ganzeRinge} Ringe sind gespeichert, aber wegen schwacher Verbindung noch nicht übertragen. Das passiert automatisch, sobald wieder Netz da ist – einfach die App irgendwann wieder öffnen.`,
          duration: 9000,
        });
      }
      router.push('/schiessnachweis');
    } catch (error) {
      logError('Fehler beim Speichern:', error);
      const grund = error instanceof Error && error.message ? error.message : 'Unbekannter Fehler';
      const nochmal = /angemeldet/i.test(grund) ? '' : ' Bitte erneut auf „Eintrag speichern“ tippen.';
      toast({ title: "Nicht gespeichert", description: `${grund}${nochmal}`, variant: "destructive", duration: 9000 });
    } finally {
      speichertGerade.current = false;
      setIsSubmitting(false);
    }
  };

  // Fortschrittsanzeige
  const steps: WizardStep[] = ['disziplin', 'methode', 'ergebnis', 'details'];
  const currentStepIndex = steps.indexOf(step);

  return (
    <div className="container mx-auto p-3 sm:p-6 max-w-lg md:max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <Link href="/schiessnachweis">
          <Button variant="ghost" size="sm" className="h-9 w-9 p-0">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <h1 className="text-xl font-bold text-primary">Neuer Eintrag</h1>
      </div>

      {/* Fortschrittsbalken */}
      <div className="flex gap-1 mb-5">
        {steps.map((s, i) => (
          <div key={s} className={`h-1.5 flex-1 rounded-full ${i <= currentStepIndex ? 'bg-primary' : 'bg-muted'}`} />
        ))}
      </div>

      {/* SCHRITT 1: Disziplin */}
      {step === 'disziplin' && (
        <Card>
          <CardContent className="pt-6 space-y-4">
            <h2 className="text-lg font-semibold">Was hast du geschossen?</h2>
            {vorbelegt && (
              <p className="text-xs text-muted-foreground -mt-2">Vorausgefüllt mit deinen letzten Angaben – bei Bedarf ändern.</p>
            )}

            <div>
              <Label>Datum</Label>
              <Input
                type="date"
                value={formData.datum}
                onChange={(e) => setFormData(prev => ({ ...prev, datum: e.target.value }))}
                className="h-12"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {WETTKAMPF_TYPEN.map(typ => (
                <button
                  key={typ.value}
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, typ: typ.value }))}
                  className={`p-3 rounded-lg border-2 text-sm font-medium transition-colors ${
                    formData.typ === typ.value
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-card text-card-foreground hover:border-primary/50'
                  }`}
                >
                  {typ.label}
                </button>
              ))}
            </div>

            <div>
              <Label>Kategorie</Label>
              <NativeSelect
                value={formData.kategorie}
                onValueChange={(v) => setFormData(prev => ({ ...prev, kategorie: v }))}
                placeholder="Kategorie wählen..."
                options={KATEGORIEN.map(k => ({ value: k, label: k }))}
              />
            </div>

            {formData.kategorie && (
              <div>
                <Label>Disziplin</Label>
                <NativeSelect
                  value={formData.disziplin}
                  onValueChange={(v) => setFormData(prev => ({ ...prev, disziplin: v }))}
                  placeholder="Disziplin wählen..."
                  options={availableDisziplinen.map(d => ({ value: d, label: d }))}
                />
              </div>
            )}

            {formData.disziplin && (
              <div>
                <Label>Anzahl Schüsse</Label>
                <Input
                  type="number"
                  value={formData.schussAnzahl}
                  onChange={(e) => setFormData(prev => ({ ...prev, schussAnzahl: e.target.value }))}
                  placeholder="z.B. 40"
                  className="text-lg h-12"
                />
              </div>
            )}

            <Button
              className="w-full h-12 text-base"
              disabled={!formData.disziplin || !formData.schussAnzahl}
              onClick={() => setStep('methode')}
            >
              Weiter <ChevronRight className="ml-2 h-5 w-5" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* SCHRITT 2: Eingabemethode */}
      {step === 'methode' && (
        <Card>
          <CardContent className="pt-6 space-y-3">
            <h2 className="text-lg font-semibold">Wie möchtest du eingeben?</h2>
            <p className="text-sm text-muted-foreground">{formData.disziplin} — {formData.schussAnzahl} Schuss</p>

            <button
              type="button"
              onClick={() => { waehleMethode('schnell'); }}
              className="w-full p-4 rounded-lg border-2 border-muted hover:border-primary text-left flex items-center gap-4 transition-colors"
            >
              <div className="p-2 bg-green-100 dark:bg-green-900/50 rounded-lg"><Hash className="h-6 w-6 text-green-700 dark:text-green-300" /></div>
              <div>
                <div className="font-medium">Schnelleingabe</div>
                <div className="text-sm text-muted-foreground">Nur Gesamtringzahl eingeben</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => { waehleMethode('serien'); }}
              className="w-full p-4 rounded-lg border-2 border-muted hover:border-primary text-left flex items-center gap-4 transition-colors"
            >
              <div className="p-2 bg-blue-100 dark:bg-blue-900/50 rounded-lg"><List className="h-6 w-6 text-blue-700 dark:text-blue-300" /></div>
              <div>
                <div className="font-medium">Serien erfassen</div>
                <div className="text-sm text-muted-foreground">Einzelne Schüsse / 10er-Serien eintragen</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => { waehleMethode('foto'); }}
              className="w-full p-4 rounded-lg border-2 border-purple-200 dark:border-purple-700 hover:border-purple-400 bg-purple-50 dark:bg-purple-950/20 text-left flex items-center gap-4 transition-colors"
            >
              <div className="p-2 bg-purple-100 dark:bg-purple-900/50 rounded-lg"><Camera className="h-6 w-6 text-purple-700 dark:text-purple-300" /></div>
              <div>
                <div className="font-medium">Scheibe fotografieren <span className="text-xs bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300 px-1.5 py-0.5 rounded ml-1">Beta</span></div>
                <div className="text-sm text-muted-foreground">KI erkennt die Ringe automatisch</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => { waehleMethode('digital'); }}
              className="w-full p-4 rounded-lg border-2 border-muted hover:border-primary text-left flex items-center gap-4 transition-colors"
            >
              <div className="p-2 bg-orange-100 dark:bg-orange-900/50 rounded-lg"><FileText className="h-6 w-6 text-orange-700 dark:text-orange-300" /></div>
              <div>
                <div className="font-medium">Ausdruck digitale Anlage <span className="text-xs bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300 px-1.5 py-0.5 rounded ml-1">Beta</span></div>
                <div className="text-sm text-muted-foreground">Meyton, Sius, Disag etc. — Foto scannen</div>
              </div>
            </button>

            <Button variant="ghost" onClick={() => setStep('disziplin')} className="w-full">
              <ChevronLeft className="mr-2 h-4 w-4" /> Zurück
            </Button>
          </CardContent>
        </Card>
      )}

      {/* SCHRITT 3: Ergebnis */}
      {step === 'ergebnis' && (
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {inputMethod === 'schnell' && 'Ergebnis eingeben'}
                {inputMethod === 'serien' && 'Serien erfassen'}
                {inputMethod === 'foto' && 'Scheibe analysieren'}
                {inputMethod === 'digital' && 'Ausdruck scannen'}
              </h2>
              <span className="text-sm text-muted-foreground">{formData.schussAnzahl} Schuss</span>
            </div>

            {/* Schnelleingabe */}
            {inputMethod === 'schnell' && (
              <div className="space-y-3">
                <div>
                  <Label>Gesamtergebnis (ganze Ringe)</Label>
                  <Input
                    type="number"
                    value={formData.ergebnisGanzeRinge}
                    onChange={(e) => setFormData(prev => ({ ...prev, ergebnisGanzeRinge: e.target.value }))}
                    placeholder="z.B. 285"
                    className="text-2xl h-14 text-center font-bold"
                    autoFocus
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Mit Zehntel (optional)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={formData.ergebnis}
                    onChange={(e) => setFormData(prev => ({ ...prev, ergebnis: e.target.value }))}
                    placeholder="z.B. 285.3"
                    className="h-10"
                  />
                </div>
              </div>
            )}

            {/* Serien */}
            {inputMethod === 'serien' && (
              <ErgebnisaufnahmeForm
                disziplin={formData.disziplin}
                onSerienChange={setSerien}
                initialSerien={serien}
                schussAnzahl={parseInt(formData.schussAnzahl) || undefined}
              />
            )}

            {/* Foto */}
            {inputMethod === 'foto' && (
              <ScheibenScanner
                discipline={(() => {
                  const d = formData.disziplin.toLowerCase();
                  if (d.includes('luftpistole') || d.includes('sportpistole') || d.includes('schnellfeuer') || d.includes('zentralfeuer')) return 'LP';
                  if (d.includes('kk') || d.includes('kleinkaliber')) return 'KK';
                  return 'LG'; // Default: Luftgewehr
                })()}
                shotCount={parseInt(formData.schussAnzahl) || 10}
                onResult={(result) => {
                  if (result.shots.length === 0) {
                    setSerien([]);
                    setBerechneteErgebnisse(null);
                    setFormData(prev => ({ ...prev, ergebnis: '', ergebnisGanzeRinge: '' }));
                    return;
                  }
                  const serienGroesse = getDisziplinConfig(formData.disziplin)?.serienGroesse || 10;
                  const newSerien: ZehnerSerie[] = [];
                  for (let i = 0; i < result.shots.length; i += serienGroesse) {
                    const chunk = result.shots.slice(i, i + serienGroesse);
                    const serieNr = Math.floor(i / serienGroesse) + 1;
                    newSerien.push({
                      id: `foto-serie-${Date.now()}-${serieNr}`,
                      serienNummer: serieNr,
                      schuesse: chunk.map((wert, idx) => ({
                        nummer: idx + 1,
                        wert: wert,
                        ring: Math.floor(wert),
                        zehntel: Math.round((wert % 1) * 10) / 10,
                      })),
                      summe: Math.round(chunk.reduce((a, b) => a + b, 0) * 10) / 10,
                    });
                  }
                  setSerien(newSerien);
                  setFormData(prev => ({ ...prev, ergebnis: result.totalWithDecimal.toString(), ergebnisGanzeRinge: result.totalWholeRings.toString() }));
                  setBerechneteErgebnisse({ mitZehntel: result.totalWithDecimal, ohneZehntel: result.totalWholeRings });
                }}
              />
            )}

            {/* Digital-Anlage Import */}
            {inputMethod === 'digital' && (
              <DigitalAnlageImport
                disziplin={formData.disziplin}
                onImport={(importedSerien) => {
                  setSerien(importedSerien);
                  if (importedSerien.length === 0) setFormData(prev => ({ ...prev, ergebnis: '', ergebnisGanzeRinge: '' }));
                }}
              />
            )}

            {/* Berechnetes Ergebnis anzeigen */}
            {berechneteErgebnisse && (inputMethod === 'serien' || inputMethod === 'foto' || inputMethod === 'digital') && (
              <div className="bg-green-50 dark:bg-green-950/30 border border-green-200 rounded-lg p-3 text-center">
                <span className="text-2xl font-bold text-green-700">{berechneteErgebnisse.ohneZehntel || 0}</span>
                <span className="text-sm text-green-600 ml-2">Ringe ({(berechneteErgebnisse.mitZehntel || 0).toFixed(1)} mit Zehntel)</span>
              </div>
            )}

            {/* Klebt unten am Bildschirm: Speichern ist immer erreichbar, auch nach langer Schussliste */}
            <div className="sticky bottom-0 z-10 -mx-6 -mb-6 mt-2 space-y-2 border-t bg-card/95 px-6 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] backdrop-blur supports-[backdrop-filter]:bg-card/80">
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => {
                  // Nichts verwerfen: erst ein Wechsel der Eingabeart setzt das Ergebnis zurück
                  setStep('methode');
                }} className="flex-shrink-0 h-12" aria-label="Zurück">
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <Button
                  className="flex-1 h-12 text-base"
                  onClick={handleSubmit}
                  disabled={isSubmitting || (!formData.ergebnisGanzeRinge && !berechneteErgebnisse)}
                >
                  <Save className="mr-2 h-5 w-5" />
                  {isSubmitting ? 'Speichere...' : 'Eintrag speichern'}
                </Button>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                disabled={!formData.ergebnisGanzeRinge && !berechneteErgebnisse}
                onClick={() => setStep('details')}
              >
                <MapPin className="mr-1 h-4 w-4" /> Ort, Notizen, Waffe … (optional)
                {formData.standort && formData.standort !== '__custom__' ? ` · ${formData.standort}` : ''}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* SCHRITT 4: Details + Speichern */}
      {step === 'details' && (
        <Card>
          <CardContent className="pt-6 space-y-4">
            <h2 className="text-lg font-semibold">Fast fertig!</h2>

            {/* Zusammenfassung */}
            <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-1">
              <div><strong>{formData.disziplin}</strong> — {formData.schussAnzahl} Schuss</div>
              <div className="text-lg font-bold text-primary">
                {berechneteErgebnisse?.ohneZehntel || formData.ergebnisGanzeRinge} Ringe
                {(() => {
                  const z = berechneteErgebnisse ? (berechneteErgebnisse.mitZehntel > berechneteErgebnisse.ohneZehntel ? berechneteErgebnisse.mitZehntel : null) : leseEingabe(formData.ergebnis);
                  return z ? <span className="ml-2 text-sm font-normal text-muted-foreground">({zahlDe(z, 1)} mit Zehntel)</span> : null;
                })()}
              </div>
              <div className="text-muted-foreground">{formData.datum} • {WETTKAMPF_TYPEN.find(t => t.value === formData.typ)?.label}</div>
            </div>

            <div>
              <Label className="flex items-center gap-1"><MapPin className="h-3 w-3" /> Ort / Schießstand (optional)</Label>
              <select
                value={formData.standort}
                onChange={(e) => setFormData(prev => ({ ...prev, standort: e.target.value }))}
                className="w-full h-10 px-3 py-2 text-sm border border-input bg-background text-foreground rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">Standort wählen...</option>
                {BELIEBTE_SCHIESSSTAENDE.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
                <option value="__custom__">✏️ Anderen Standort eingeben...</option>
              </select>
              {(formData.standort === '__custom__' || (formData.standort && !BELIEBTE_SCHIESSSTAENDE.includes(formData.standort as any) && formData.standort !== '')) && (
                <Input
                  className="mt-2 h-12"
                  value={formData.standort === '__custom__' ? '' : formData.standort}
                  onChange={(e) => setFormData(prev => ({ ...prev, standort: e.target.value }))}
                  placeholder="Standort eingeben..."
                  autoFocus
                />
              )}
            </div>

            <div>
              <Label>Notizen (optional)</Label>
              <Textarea
                value={formData.notizen}
                onChange={(e) => setFormData(prev => ({ ...prev, notizen: e.target.value }))}
                placeholder="Bemerkungen zum Training..."
                rows={2}
              />
            </div>

            {/* Optionale Details */}
            <details className="group">
              <summary className="text-sm font-medium text-muted-foreground cursor-pointer hover:text-foreground">
                ▸ Weitere Details (Wetter, Waffe, Munition)
              </summary>
              <div className="mt-3 space-y-3 pl-2 border-l-2 border-muted">
                <div>
                  <Label className="text-xs">Wetter</Label>
                  <Input
                    value={formData.wetter}
                    onChange={(e) => setFormData(prev => ({ ...prev, wetter: e.target.value }))}
                    placeholder="z.B. Sonnig, 20°C"
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="text-xs">Waffe</Label>
                  <Input
                    value={formData.waffe}
                    onChange={(e) => setFormData(prev => ({ ...prev, waffe: e.target.value }))}
                    placeholder="z.B. Feinwerkbau 800X"
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="text-xs">Munition</Label>
                  <Input
                    value={formData.munition}
                    onChange={(e) => setFormData(prev => ({ ...prev, munition: e.target.value }))}
                    placeholder="z.B. RWS R10 Match"
                    className="h-10"
                  />
                </div>
              </div>
            </details>

            <div className="sticky bottom-0 z-10 -mx-6 -mb-6 flex gap-2 border-t bg-card/95 px-6 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] backdrop-blur supports-[backdrop-filter]:bg-card/80">
              <Button variant="ghost" onClick={() => setStep('ergebnis')} className="flex-shrink-0 h-12" aria-label="Zurück">
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <Button
                className="flex-1 h-12 text-base"
                onClick={handleSubmit}
                disabled={isSubmitting}
              >
                <Save className="mr-2 h-5 w-5" />
                {isSubmitting ? 'Speichere...' : 'Eintrag speichern'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
