"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { logError } from '@/lib/utils/secure-logger';
import { useRouter, useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { FehlerKarte } from "@/components/ui/fehler-karte";
import { ArrowLeft, Save, Trash2, ChevronDown, Target, MapPin } from "lucide-react";
import Link from "next/link";
import { SchießnachweisService } from "@/lib/services/schiessnachweis-service";
import { SchießEintrag, KATEGORIEN, getDisziplinenByKategorie, getDisziplinConfig, WETTKAMPF_TYPEN, BELIEBTE_SCHIESSSTAENDE, ZehnerSerie } from "@/types/schiessnachweis";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ErgebnisaufnahmeForm } from "@/components/schiessnachweis/ErgebnisaufnahmeForm";
import { ausSerien, ergebnisText, leseEingabe, leseErgebnis, pruefeErgebnis, schreibeErgebnis, zahlDe, type ErgebnisWerte } from "@/lib/schiessnachweis/ergebnis";
import { datumAusEingabe, tagSchluessel } from "@/lib/schiessnachweis/datum";
import { loginUrlMitRueckkehr } from "@/lib/auth/login-redirect";
import { behandleLadefehler } from "@/lib/utils/verbindung";

const LISTE = "/schiessnachweis/eintraege";
const CUSTOM = "__custom__";

type LadeStatus = 'laden' | 'fehler' | 'nichtGefunden' | 'abgemeldet' | 'bereit';

interface FormState {
  datum: string;
  typ: SchießEintrag['typ'];
  kategorie: string;
  disziplin: string;
  schussAnzahl: string;
  ganz: string;
  zehntel: string;
  standort: string;
  schiessstand: string;
  wetter: string;
  waffe: string;
  munition: string;
  notizen: string;
}

const alsKomma = (v: number): string => String(v).replace('.', ',');
const kategorieVon = (disziplin: string): string =>
  KATEGORIEN.find(k => getDisziplinenByKategorie(k).some(d => d.name === disziplin)) ?? '';

export default function EintragBearbeitenPage() {
  const router = useRouter();
  const params = useParams();
  const { toast } = useToast();
  const id = String(Array.isArray(params?.id) ? params.id[0] : params?.id ?? '');

  const [eintrag, setEintrag] = useState<SchießEintrag | null>(null);
  const [status, setStatus] = useState<LadeStatus>('laden');
  const [ladeFehler, setLadeFehler] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [ausgangszustand, setAusgangszustand] = useState<string | null>(null);
  const [serien, setSerien] = useState<ZehnerSerie[]>([]);
  const [serienGeaendert, setSerienGeaendert] = useState(false);
  const [serienKey, setSerienKey] = useState(0);
  const [showSerien, setShowSerien] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [standortEigener, setStandortEigener] = useState(false);
  const hatSchiessstand = !!eintrag?.schiessstand;

  const speichertGerade = useRef(false);
  const loescht = useRef(false);
  const verlassenOk = useRef(false);

  const laden = async () => {
    if (!id) return;
    setStatus('laden');
    try {
      const einträge = await SchießnachweisService.getEinträge();
      const gefunden = einträge.find(e => e.id === id);
      if (!gefunden) {
        // getEinträge liefert ohne Anmeldung eine leere Liste: dann ist es kein "gibt es nicht"
        const { auth } = await import('@/lib/firebase/config');
        setStatus(auth.currentUser ? 'nichtGefunden' : 'abgemeldet');
        return;
      }
      const w = leseErgebnis(gefunden);
      const datumOk = gefunden.datum instanceof Date && !isNaN(gefunden.datum.getTime());
      const start: FormState = {
        datum: datumOk ? tagSchluessel(gefunden.datum) : '',
        typ: gefunden.typ,
        kategorie: kategorieVon(gefunden.disziplin),
        disziplin: gefunden.disziplin || '',
        schussAnzahl: gefunden.schussAnzahl > 0 ? String(gefunden.schussAnzahl) : '',
        ganz: w.ganz > 0 ? String(w.ganz) : '',
        zehntel: w.zehntel !== null ? alsKomma(w.zehntel) : '',
        standort: gefunden.standort || '',
        schiessstand: gefunden.schiessstand || '',
        wetter: gefunden.wetter || '',
        waffe: gefunden.waffe || '',
        munition: gefunden.munition || '',
        notizen: gefunden.notizen || '',
      };
      setEintrag(gefunden);
      setForm(start);
      setSerien(Array.isArray(gefunden.serien) ? gefunden.serien : []);
      setSerienGeaendert(false);
      setShowSerien(false);
      setStandortEigener(false);
      setShowDetails(!!(start.standort || start.wetter || start.waffe || start.munition || start.notizen || start.schiessstand));
      setAusgangszustand(JSON.stringify([start, false]));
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

  const geaendert = useMemo(
    () => ausgangszustand !== null && form !== null && JSON.stringify([form, serienGeaendert]) !== ausgangszustand,
    [ausgangszustand, form, serienGeaendert]
  );

  // Schutz vor versehentlichem Verlassen (Tab schließen, Neuladen)
  useEffect(() => {
    if (!geaendert) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (verlassenOk.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [geaendert]);

  // Schutz vor Zurück-Wischen (iPhone) und Zurück-Taste: Ein zusätzlicher Verlaufseintrag fängt
  // das erste "Zurück" ab; erst nach Bestätigung geht es wirklich zurück.
  const zurueckSchutz = useRef(false);
  const schutzAbbauen = useRef<() => void>(() => {});
  const geaendertRef = useRef(false);
  geaendertRef.current = geaendert;
  useEffect(() => {
    if (!geaendert || zurueckSchutz.current) return;
    zurueckSchutz.current = true;
    // Gleiche Adresse und gleicher Router-Zustand, damit Next.js nichts neu lädt
    window.history.pushState(window.history.state, '', window.location.href);
    const beiZurueck = () => {
      if (!zurueckSchutz.current) return;
      if (verlassenOk.current || !geaendertRef.current || window.confirm('Du hast ungespeicherte Änderungen. Wirklich verlassen und verwerfen?')) {
        zurueckSchutz.current = false;
        verlassenOk.current = true;
        window.history.back();
      } else {
        window.history.pushState(window.history.state, '', window.location.href);
      }
    };
    window.addEventListener('popstate', beiZurueck);
    schutzAbbauen.current = () => window.removeEventListener('popstate', beiZurueck);
  }, [geaendert]);
  useEffect(() => () => {
    // Beim Verlassen über Links/Speichern: Listener entfernen, damit er auf der nächsten Seite nichts abfängt
    zurueckSchutz.current = false;
    schutzAbbauen.current();
  }, []);

  const setzen = (teil: Partial<FormState>) => setForm(prev => (prev ? { ...prev, ...teil } : prev));

  const zurueckKlick = (e: React.MouseEvent) => {
    if (geaendert && !verlassenOk.current && !window.confirm('Du hast ungespeicherte Änderungen. Wirklich verlassen und verwerfen?')) {
      e.preventDefault();
    }
  };

  const eintragsName = (): string => {
    if (!eintrag) return 'Eintrag';
    const w = leseErgebnis(eintrag);
    const datum = eintrag.datum instanceof Date && !isNaN(eintrag.datum.getTime()) ? ` vom ${format(eintrag.datum, 'dd.MM.yyyy')}` : '';
    return `${eintrag.disziplin || 'Eintrag'}${datum} (${zahlDe(w.ganz, 0)} Ringe)`;
  };

  const handleSave = async () => {
    if (!eintrag || !form || speichertGerade.current) return;

    const schussAnzahl = parseInt(form.schussAnzahl, 10);
    if (!form.disziplin) {
      toast({ title: "Disziplin fehlt", description: "Bitte wähle eine Disziplin aus.", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(schussAnzahl) || schussAnzahl <= 0) {
      toast({ title: "Schusszahl prüfen", description: "Bitte gib eine gültige Schusszahl ein (mindestens 1).", variant: "destructive" });
      return;
    }
    const datum = datumAusEingabe(form.datum);
    if (!datum) {
      toast({ title: "Datum fehlt", description: "Bitte wähle ein Datum aus.", variant: "destructive" });
      return;
    }
    const zehntelWert = leseEingabe(form.zehntel);
    const werte: ErgebnisWerte = {
      ganz: leseEingabe(form.ganz) ?? 0,
      zehntel: zehntelWert !== null && zehntelWert > 0 ? zehntelWert : null,
    };
    const fehlerText = pruefeErgebnis(werte, schussAnzahl, getDisziplinConfig(form.disziplin)?.kommastellen ? 10.9 : 10);
    if (fehlerText) {
      toast({ title: "Ergebnis prüfen", description: fehlerText, variant: "destructive" });
      return;
    }

    speichertGerade.current = true;
    setIsSaving(true);
    try {
      const result = await SchießnachweisService.updateEintrag(eintrag.id, {
        datum,
        typ: form.typ,
        disziplin: form.disziplin,
        schussAnzahl,
        ...schreibeErgebnis(werte),
        // Nur schreiben, wenn die Serien bearbeitet wurden; leere Liste entfernt vorhandene Serien wirklich
        ...(serienGeaendert ? { serien } : {}),
        standort: form.standort.trim(),
        ...(hatSchiessstand ? { schiessstand: form.schiessstand.trim() } : {}),
        wetter: form.wetter.trim(),
        munition: form.munition.trim(),
        waffe: form.waffe.trim(),
        notizen: form.notizen.trim(),
      }, eintrag);

      verlassenOk.current = true;
      toast(result.uebertragen
        ? { title: "✅ Gespeichert", description: "Der Eintrag wurde aktualisiert." }
        : {
            title: "📱 Auf dem Gerät gesichert",
            description: "Deine Änderung ist gespeichert, aber wegen schwacher Verbindung noch nicht übertragen. Das passiert automatisch, sobald wieder Netz da ist. Öffne die App dazu einfach später noch einmal.",
            duration: 9000,
          });
      // Kein router.refresh(): Die Liste lädt selbst; ein Neuladen vom Server scheiterte bei schwachem Netz.
      router.push(LISTE);
    } catch (error) {
      logError('Fehler beim Speichern der Änderung:', error);
      if ((error as { code?: string })?.code === 'not-found') {
        verlassenOk.current = true;
        toast({
          title: "Eintrag existiert nicht mehr",
          description: "Dieser Eintrag wurde gelöscht, zum Beispiel auf einem anderen Gerät. Deine Änderung konnte nicht gespeichert werden.",
          variant: "destructive",
          duration: 9000,
        });
        router.push(LISTE);
        return;
      }
      const grund = error instanceof Error && error.message ? error.message : 'Unbekannter Fehler.';
      toast({
        title: "Nicht gespeichert",
        description: /angemeldet/i.test(grund) ? grund : `${grund} Bitte tippe erneut auf „Speichern“.`,
        variant: "destructive",
        duration: 9000,
      });
    } finally {
      speichertGerade.current = false;
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!eintrag || loescht.current) return;
    if (!window.confirm(`${eintragsName()} wirklich löschen?`)) return;
    loescht.current = true;
    setIsDeleting(true);
    try {
      await SchießnachweisService.deleteEintrag(eintrag.id);
      verlassenOk.current = true;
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
    } finally {
      loescht.current = false;
      setIsDeleting(false);
    }
  };

  const beiSerienAenderung = (neu: ZehnerSerie[]) => {
    setSerien(neu);
    setSerienGeaendert(true);
    const w = ausSerien(neu);
    if (w) setForm(prev => (prev ? { ...prev, ganz: w.ganz > 0 ? String(w.ganz) : '', zehntel: w.zehntel !== null ? alsKomma(w.zehntel) : '' } : prev));
  };

  const alleSerienEntfernen = () => {
    if (!window.confirm('Alle Serien dieses Eintrags entfernen? Das Gesamtergebnis oben bleibt unverändert.')) return;
    setSerien([]);
    setSerienGeaendert(true);
    setSerienKey(k => k + 1);
  };

  const rahmen = (inhalt: React.ReactNode) => (
    <div className="container mx-auto p-4 sm:p-6 max-w-2xl">{inhalt}</div>
  );

  if (status === 'laden') {
    return rahmen(<div className="text-center py-8"><p className="text-muted-foreground">Lade Eintrag...</p></div>);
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
        <p className="text-muted-foreground text-sm">Melde dich an, um diesen Eintrag zu bearbeiten.</p>
        <Button asChild><Link href={loginUrlMitRueckkehr(`${LISTE}/${id}`)}>Zum Login</Link></Button>
      </div>
    );
  }
  if (status === 'nichtGefunden' || !eintrag || !form) {
    return rahmen(
      <div className="text-center py-8 space-y-3">
        <p className="font-semibold">Eintrag nicht gefunden</p>
        <p className="text-muted-foreground text-sm">Dieser Eintrag existiert nicht (mehr). Vielleicht wurde er gelöscht.</p>
        <Button asChild><Link href={LISTE}>Zurück zu den Einträgen</Link></Button>
      </div>
    );
  }

  const disziplinConfig = getDisziplinConfig(form.disziplin);
  const listenDisziplinen: string[] = form.kategorie ? getDisziplinenByKategorie(form.kategorie).map(d => d.name as string) : [];
  // Unbekannte (alte/importierte) Disziplin bleibt auswählbar, damit sie nicht stillschweigend verloren geht
  const disziplinOptionen = form.disziplin && !listenDisziplinen.includes(form.disziplin) ? [form.disziplin, ...listenDisziplinen] : listenDisziplinen;
  const standortInListe = BELIEBTE_SCHIESSSTAENDE.includes(form.standort as typeof BELIEBTE_SCHIESSSTAENDE[number]);
  const standortEigenerModus = standortEigener || (form.standort !== '' && !standortInListe);
  const serienW = ausSerien(serien);
  const serienZusammenfassung = serien.length > 0
    ? `${serien.length} ${serien.length === 1 ? 'Serie' : 'Serien'}${serienW ? ` · ${ergebnisText(serienW)}` : ' · noch keine Werte'}`
    : 'Keine Serien erfasst';
  const erstelltAm = eintrag.createdAt instanceof Date && !isNaN(eintrag.createdAt.getTime()) ? format(eintrag.createdAt, 'dd.MM.yyyy HH:mm') : null;
  const ziffern = (t: string) => t.replace(/\D/g, '');

  return (
    <div className="container mx-auto p-4 sm:p-6 max-w-2xl">
      <div className="mb-4">
        <Button asChild variant="ghost" className="mb-2 min-h-[44px]">
          <Link href={LISTE} onClick={zurueckKlick}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Zurück zu den Einträgen
          </Link>
        </Button>
        <div className="flex items-center gap-3 mb-1">
          <Target className="h-7 w-7 text-blue-600" />
          <h1 className="text-2xl font-bold">Eintrag bearbeiten</h1>
        </div>
        {(erstelltAm || eintrag.ausstehend) && (
          <p className="text-sm text-muted-foreground">
            {erstelltAm && <>Erstellt am {erstelltAm}</>}
            {eintrag.ausstehend && <span className="ml-2 text-amber-700">📱 noch nicht übertragen</span>}
          </p>
        )}
      </div>

      <Card>
        <CardContent className="pt-6 space-y-6">
          {/* 1. Datum / Art */}
          <div>
            <Label htmlFor="datum">Datum *</Label>
            <Input
              id="datum"
              type="date"
              value={form.datum}
              onChange={(e) => setzen({ datum: e.target.value })}
              required
              className="h-12 text-base md:text-base"
            />
          </div>
          <div>
            <Label htmlFor="typ">Art der Aktivität *</Label>
            <NativeSelect
              id="typ"
              value={form.typ}
              onValueChange={(value) => setzen({ typ: value as SchießEintrag['typ'] })}
              options={WETTKAMPF_TYPEN.map(typ => ({ value: typ.value, label: `${typ.icon} ${typ.label}` }))}
              className="h-12 text-base"
            />
          </div>

          {/* 2. Kategorie / Disziplin */}
          <div>
            <Label htmlFor="kategorie">Kategorie *</Label>
            <NativeSelect
              id="kategorie"
              value={form.kategorie}
              onValueChange={(value) => {
                const neueListe: string[] = getDisziplinenByKategorie(value).map(d => d.name as string);
                setzen({ kategorie: value, disziplin: neueListe.includes(form.disziplin) ? form.disziplin : '' });
              }}
              placeholder="Kategorie wählen..."
              options={KATEGORIEN.map(k => ({ value: k, label: k }))}
              className="h-12 text-base"
            />
          </div>
          {(form.kategorie || form.disziplin) && (
            <div>
              <Label htmlFor="disziplin">Disziplin *</Label>
              <NativeSelect
                id="disziplin"
                value={form.disziplin}
                onValueChange={(value) => setzen({ disziplin: value })}
                placeholder="Disziplin wählen..."
                options={disziplinOptionen.map(d => ({ value: d, label: d }))}
                className="h-12 text-base"
              />
            </div>
          )}

          {/* 3. Schusszahl */}
          <div>
            <Label htmlFor="schussAnzahl">Anzahl Schüsse *</Label>
            <Input
              id="schussAnzahl"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={form.schussAnzahl}
              onChange={(e) => setzen({ schussAnzahl: ziffern(e.target.value).slice(0, 4) })}
              placeholder="z. B. 40"
              className="h-12 text-base md:text-base font-semibold"
            />
          </div>

          {/* 4. Ergebnis */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="ergebnisGanzeRinge" className="flex items-center gap-2">
                <span className="w-3 h-3 bg-blue-500 rounded-full"></span>
                Ganze Ringe *
              </Label>
              <Input
                id="ergebnisGanzeRinge"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={form.ganz}
                onChange={(e) => setzen({ ganz: ziffern(e.target.value).slice(0, 4) })}
                placeholder="z. B. 337"
                className="h-14 text-xl md:text-xl font-bold"
              />
              <p className="text-xs text-muted-foreground mt-1">Summe der ganzen Ringe (0 bis 10 pro Schuss)</p>
            </div>
            <div>
              <Label htmlFor="ergebnisZehntel" className="flex items-center gap-2">
                <span className="w-3 h-3 bg-green-500 rounded-full"></span>
                Mit Zehntel (optional)
              </Label>
              <Input
                id="ergebnisZehntel"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={form.zehntel}
                onChange={(e) => {
                  const t = e.target.value;
                  if (/^\d{0,4}([.,]\d?)?$/.test(t)) setzen({ zehntel: t });
                }}
                placeholder="z. B. 345,6"
                className="h-12 text-base md:text-base font-semibold border-green-200 focus:border-green-400"
              />
              <p className="text-xs text-muted-foreground mt-1">Gesamtergebnis mit Zehnteln, mit Komma (z. B. 345,6)</p>
            </div>

            {/* Serien: eingeklappt, mit Einzeiler */}
            {disziplinConfig && (
              <div className="border rounded-lg p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">Serien (optional)</div>
                    <div className="text-xs text-muted-foreground truncate">{serienZusammenfassung}</div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-[44px] flex-shrink-0"
                    onClick={() => setShowSerien(s => !s)}
                    aria-expanded={showSerien}
                  >
                    <ChevronDown className={`h-4 w-4 mr-1 transition-transform ${showSerien ? 'rotate-180' : ''}`} />
                    {showSerien ? 'Zuklappen' : serien.length > 0 ? 'Ansehen' : 'Erfassen'}
                  </Button>
                </div>
                {showSerien && (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Das Ergebnis oben ändert sich erst, wenn du einen Schuss oder eine Summe änderst.
                    </p>
                    <ErgebnisaufnahmeForm
                      key={serienKey}
                      disziplin={form.disziplin}
                      onSerienChange={beiSerienAenderung}
                      initialSerien={serien}
                      schussAnzahl={parseInt(form.schussAnzahl, 10) || undefined}
                    />
                    {serien.length > 0 && (
                      <Button type="button" variant="ghost" size="sm" className="min-h-[44px] text-red-600" onClick={alleSerienEntfernen}>
                        <Trash2 className="h-4 w-4 mr-1" />
                        Alle Serien entfernen
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. Optionale Details */}
          <div className="border-t pt-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <Label className="text-base font-semibold">Weitere Angaben (optional)</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-[44px]"
                onClick={() => setShowDetails(s => !s)}
                aria-expanded={showDetails}
              >
                <ChevronDown className={`h-4 w-4 mr-2 transition-transform ${showDetails ? 'rotate-180' : ''}`} />
                {showDetails ? 'Weniger' : 'Mehr'}
              </Button>
            </div>
            {showDetails && (
              <div className="space-y-4">
                <div>
                  <Label htmlFor="standort" className="flex items-center gap-1"><MapPin className="h-3 w-3" /> Ort / Schießstand</Label>
                  <NativeSelect
                    id="standort"
                    value={standortEigenerModus ? CUSTOM : form.standort}
                    onValueChange={(value) => {
                      if (value === CUSTOM) {
                        setStandortEigener(true);
                        if (standortInListe) setzen({ standort: '' });
                      } else {
                        setStandortEigener(false);
                        setzen({ standort: value });
                      }
                    }}
                    placeholder="Standort wählen..."
                    options={[
                      ...BELIEBTE_SCHIESSSTAENDE.map(s => ({ value: s, label: s })),
                      { value: CUSTOM, label: "✏️ Anderen Standort eingeben..." },
                    ]}
                    className="h-12 text-base"
                  />
                  {standortEigenerModus && (
                    <Input
                      className="mt-2 h-12 text-base md:text-base"
                      aria-label="Standort"
                      value={standortInListe ? '' : form.standort}
                      onChange={(e) => setzen({ standort: e.target.value })}
                      placeholder="Standort eingeben..."
                    />
                  )}
                </div>
                {hatSchiessstand && (
                  <div>
                    <Label htmlFor="schiessstand">Schießstand (älterer Eintrag)</Label>
                    <Input
                      id="schiessstand"
                      value={form.schiessstand}
                      onChange={(e) => setzen({ schiessstand: e.target.value })}
                      placeholder="z. B. Einbecker Schützengilde"
                      className="h-12 text-base md:text-base"
                    />
                  </div>
                )}
                <div>
                  <Label htmlFor="wetter">Wetter</Label>
                  <Input
                    id="wetter"
                    value={form.wetter}
                    onChange={(e) => setzen({ wetter: e.target.value })}
                    placeholder="z. B. Sonnig, 20 °C"
                    className="h-12 text-base md:text-base"
                  />
                </div>
                <div>
                  <Label htmlFor="waffe">Waffe</Label>
                  <Input
                    id="waffe"
                    value={form.waffe}
                    onChange={(e) => setzen({ waffe: e.target.value })}
                    placeholder="z. B. Anschütz 1827"
                    className="h-12 text-base md:text-base"
                  />
                </div>
                <div>
                  <Label htmlFor="munition">Munition</Label>
                  <Input
                    id="munition"
                    value={form.munition}
                    onChange={(e) => setzen({ munition: e.target.value })}
                    placeholder="z. B. RWS R50"
                    className="h-12 text-base md:text-base"
                  />
                </div>
                <div>
                  <Label htmlFor="notizen">Notizen</Label>
                  <Textarea
                    id="notizen"
                    value={form.notizen}
                    onChange={(e) => setzen({ notizen: e.target.value })}
                    placeholder="Bemerkungen..."
                    rows={3}
                    className="text-base"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Löschen: bewusst weit weg von Speichern */}
          <div className="border-t pt-4 text-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              disabled={isDeleting || isSaving}
              className="min-h-[44px] text-red-600 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4 mr-1" />
              {isDeleting ? 'Wird gelöscht …' : 'Eintrag löschen'}
            </Button>
          </div>

          {/* Klebt unten am Bildschirm: Speichern ist immer erreichbar */}
          <div className="sticky bottom-0 z-10 -mx-6 -mb-6 border-t bg-card/95 px-6 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] backdrop-blur supports-[backdrop-filter]:bg-card/80">
            <Button
              onClick={handleSave}
              disabled={isSaving || isDeleting}
              className="w-full h-12 text-base flex items-center gap-2"
            >
              <Save className="h-5 w-5" />
              {isSaving ? 'Wird übertragen …' : 'Speichern'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
