// Reine Berechnungen für die Statistik-Seite (keine React-/Firebase-Abhängigkeit, daher testbar).
//
// Grundregeln:
//  - Ergebnisse werden NUR über leseErgebnis() gelesen.
//  - Es wird nie über verschiedene Disziplinen oder Schusszahlen gemittelt. Gruppe = Disziplin + Schusszahl.
//  - Gruppenübergreifende Vergleiche laufen nur über Ringe pro Schuss.
//  - Einträge ohne gültiges Ergebnis oder ohne gültige Schusszahl zählen in Häufigkeiten, nicht in Durchschnitten.
import { subMonths } from 'date-fns';
import { leseErgebnis, vergleichswert, proSchuss } from './ergebnis';
import { tagSchluessel, anzahlSchiesstage } from './datum';

export interface StatistikEintrag {
  id: string;
  datum: Date;
  typ: string;
  disziplin: string;
  schussAnzahl: number;
  ergebnis?: number;
  ergebnisGanzeRinge?: number;
  ergebnisZehntel?: number | null;
  serien?: unknown;
  standort?: string;
}

export interface Bewertung {
  ganz: number;
  zehntel: number | null;
  /** Zehntel, wenn vorhanden, sonst ganze Ringe */
  wert: number;
  /** Gültige Schusszahl oder null */
  schuss: number | null;
  proSchuss: number | null;
  /** Ergebnis > 0 und Schusszahl > 0 */
  gueltig: boolean;
}

export function bewerteEintrag(e: StatistikEintrag): Bewertung {
  const erg = leseErgebnis(e);
  const schuss = typeof e.schussAnzahl === 'number' && Number.isFinite(e.schussAnzahl) && e.schussAnzahl > 0 ? e.schussAnzahl : null;
  const wert = vergleichswert(erg);
  return {
    ganz: erg.ganz,
    zehntel: erg.zehntel,
    wert,
    schuss,
    proSchuss: schuss !== null ? proSchuss(wert, schuss) : null,
    gueltig: erg.ganz > 0 && schuss !== null,
  };
}

// ---------- Gruppen (Disziplin + Schusszahl) ----------

export function gruppenSchluessel(e: Pick<StatistikEintrag, 'disziplin' | 'schussAnzahl'>): string {
  const n = typeof e.schussAnzahl === 'number' && Number.isFinite(e.schussAnzahl) && e.schussAnzahl > 0 ? e.schussAnzahl : 0;
  return `${e.disziplin}|${n}`;
}

export function gruppenLabel(schluessel: string): string {
  const i = schluessel.lastIndexOf('|');
  const disziplin = i >= 0 ? schluessel.slice(0, i) : schluessel;
  const n = i >= 0 ? Number(schluessel.slice(i + 1)) : 0;
  return n > 0 ? `${disziplin} · ${n} Schuss` : `${disziplin} · Schusszahl unbekannt`;
}

export interface MittelProSchuss {
  /** Mittel der Ringe pro Schuss; null, wenn kein gültiger Eintrag */
  wert: number | null;
  /** Anzahl gültiger Einträge im Mittel */
  n: number;
  /** true = Zehntel-Werte verwendet (nur wenn ALLE gültigen Einträge Zehntel haben) */
  mitZehntel: boolean;
}

/** Mittel der Ringe pro Schuss über gültige Einträge. Zehntel nur, wenn alle gültigen Einträge welche haben (sonst ganze Ringe). */
export function mittelProSchuss(eintraege: StatistikEintrag[], nurGanz = false): MittelProSchuss {
  const gueltige = eintraege.map(bewerteEintrag).filter(b => b.gueltig);
  if (gueltige.length === 0) return { wert: null, n: 0, mitZehntel: false };
  const mitZehntel = !nurGanz && gueltige.every(b => b.zehntel !== null);
  const summe = gueltige.reduce((s, b) => s + (mitZehntel ? (b.zehntel as number) : b.ganz) / (b.schuss as number), 0);
  return { wert: summe / gueltige.length, n: gueltige.length, mitZehntel };
}

export interface GruppenStatistik {
  schluessel: string;
  label: string;
  disziplin: string;
  schussAnzahl: number;
  anzahl: number;
  gueltig: number;
  schiesstage: number;
  /** Ø Ergebnis dieser Gruppe (Zehntel nur, wenn alle gültigen Einträge Zehntel haben) */
  durchschnitt: number | null;
  mitZehntel: boolean;
  durchschnittProSchuss: number | null;
}

export function gruppiere(eintraege: StatistikEintrag[]): GruppenStatistik[] {
  const karte = new Map<string, StatistikEintrag[]>();
  for (const e of eintraege) {
    const k = gruppenSchluessel(e);
    const liste = karte.get(k);
    if (liste) liste.push(e);
    else karte.set(k, [e]);
  }
  const ergebnis: GruppenStatistik[] = [];
  for (const [schluessel, liste] of karte) {
    const m = mittelProSchuss(liste);
    const schuss = Number(schluessel.slice(schluessel.lastIndexOf('|') + 1)) || 0;
    ergebnis.push({
      schluessel,
      label: gruppenLabel(schluessel),
      disziplin: liste[0].disziplin,
      schussAnzahl: schuss,
      anzahl: liste.length,
      gueltig: m.n,
      schiesstage: anzahlSchiesstage(liste.map(e => e.datum)),
      durchschnitt: m.wert !== null && schuss > 0 ? m.wert * schuss : null,
      mitZehntel: m.mitZehntel,
      durchschnittProSchuss: m.wert,
    });
  }
  return ergebnis.sort((a, b) => b.anzahl - a.anzahl || a.label.localeCompare(b.label, 'de'));
}

/** Rangliste der Gruppen nach Ringen pro Schuss (Gruppen ohne gültige Einträge entfallen). */
export function gruppenRangliste(eintraege: StatistikEintrag[]): GruppenStatistik[] {
  return gruppiere(eintraege)
    .filter(g => g.durchschnittProSchuss !== null)
    .sort((a, b) => (b.durchschnittProSchuss as number) - (a.durchschnittProSchuss as number));
}

// ---------- Beste Ergebnisse ----------

export interface BesterEintrag {
  rang: number;
  id: string;
  datum: Date;
  typ: string;
  standort: string;
  ganz: number;
  zehntel: number | null;
  wert: number;
}

/** Beste Einträge INNERHALB einer Gruppe (gleiche Disziplin und Schusszahl). Ungültige Einträge entfallen. */
export function besteEintraege(eintraege: StatistikEintrag[], limit = 5): BesterEintrag[] {
  return eintraege
    .map(e => ({ e, b: bewerteEintrag(e) }))
    .filter(x => x.b.gueltig)
    .sort((a, b) => b.b.wert - a.b.wert || b.e.datum.getTime() - a.e.datum.getTime())
    .slice(0, limit)
    .map((x, i) => ({
      rang: i + 1,
      id: x.e.id,
      datum: x.e.datum,
      typ: x.e.typ,
      standort: x.e.standort ?? '',
      ganz: x.b.ganz,
      zehntel: x.b.zehntel,
      wert: x.b.wert,
    }));
}

export interface BesteJeGruppe {
  schluessel: string;
  label: string;
  eintraege: BesterEintrag[];
}

export function besteJeGruppe(eintraege: StatistikEintrag[], limit = 5): BesteJeGruppe[] {
  const karte = new Map<string, StatistikEintrag[]>();
  for (const e of eintraege) {
    const k = gruppenSchluessel(e);
    karte.set(k, [...(karte.get(k) ?? []), e]);
  }
  return gruppiere(eintraege)
    .map(g => ({ schluessel: g.schluessel, label: g.label, eintraege: besteEintraege(karte.get(g.schluessel) ?? [], limit) }))
    .filter(g => g.eintraege.length > 0);
}

// ---------- Training vs. Wettkampf ----------

export interface TypStatistik {
  anzahl: number;
  gueltig: number;
  proSchuss: number | null;
}

export interface TrainingVsWettkampf {
  training: TypStatistik;
  wettkampf: TypStatistik;
  /** Vergleich nur, wenn beide Seiten einen gültigen Durchschnitt haben */
  vergleichMoeglich: boolean;
  trend: 'wettkampf-besser' | 'training-besser' | 'gleich' | null;
}

export function trainingVsWettkampf(eintraege: StatistikEintrag[]): TrainingVsWettkampf {
  const t = eintraege.filter(e => e.typ === 'training');
  const w = eintraege.filter(e => e.typ === 'wettkampf');
  // Gleiche Basis für beide Seiten: Zehntel nur, wenn beide Seiten komplett Zehntel haben
  const beideZehntel = mittelProSchuss(t).mitZehntel && mittelProSchuss(w).mitZehntel;
  const mt = mittelProSchuss(t, !beideZehntel);
  const mw = mittelProSchuss(w, !beideZehntel);
  const vergleichMoeglich = mt.wert !== null && mw.wert !== null;
  let trend: TrainingVsWettkampf['trend'] = null;
  if (vergleichMoeglich) {
    const d = Math.round((mw.wert as number) * 100) - Math.round((mt.wert as number) * 100);
    trend = d > 0 ? 'wettkampf-besser' : d < 0 ? 'training-besser' : 'gleich';
  }
  return {
    training: { anzahl: t.length, gueltig: mt.n, proSchuss: mt.wert },
    wettkampf: { anzahl: w.length, gueltig: mw.n, proSchuss: mw.wert },
    vergleichMoeglich,
    trend,
  };
}

// ---------- Verlauf ----------

export interface VerlaufPunkt {
  id: string;
  idx: number;
  datumKurz: string;
  datumLang: string;
  typ: string;
  disziplin: string;
  schussAnzahl: number;
  ganz: number;
  zehntel: number | null;
  wert: number;
  proSchuss: number;
  /** Wert, der gezeichnet wird */
  y: number;
}

function datumKurz(d: Date): string {
  const t = tagSchluessel(d);
  return t ? `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(2, 4)}` : '';
}
function datumLang(d: Date): string {
  const t = tagSchluessel(d);
  return t ? `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}` : '';
}

/** Verlauf chronologisch. 'proSchuss' für gemischte Gruppen (vergleichbar), 'ergebnis' für genau eine Gruppe. Ungültige Einträge entfallen. */
export function verlaufPunkte(eintraege: StatistikEintrag[], modus: 'proSchuss' | 'ergebnis'): VerlaufPunkt[] {
  return eintraege
    .map(e => ({ e, b: bewerteEintrag(e) }))
    .filter(x => x.b.gueltig)
    .sort((a, b) => a.e.datum.getTime() - b.e.datum.getTime())
    .map((x, i) => ({
      id: x.e.id,
      idx: i,
      datumKurz: datumKurz(x.e.datum),
      datumLang: datumLang(x.e.datum),
      typ: x.e.typ,
      disziplin: x.e.disziplin,
      schussAnzahl: x.b.schuss as number,
      ganz: x.b.ganz,
      zehntel: x.b.zehntel,
      wert: x.b.wert,
      proSchuss: x.b.proSchuss as number,
      y: modus === 'proSchuss' ? Math.round((x.b.proSchuss as number) * 100) / 100 : x.b.wert,
    }));
}

// ---------- Verteilungen ----------

export function disziplinVerteilung(eintraege: StatistikEintrag[]): Array<{ name: string; anzahl: number; prozent: number }> {
  const karte = new Map<string, number>();
  for (const e of eintraege) karte.set(e.disziplin, (karte.get(e.disziplin) ?? 0) + 1);
  const gesamt = eintraege.length;
  return [...karte.entries()]
    .map(([name, anzahl]) => ({ name, anzahl, prozent: gesamt > 0 ? Math.round((anzahl / gesamt) * 100) : 0 }))
    .sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name, 'de'));
}

export const WOCHENTAGE_KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;

/** Verschiedene Schießtage je Wochentag (Mo..So). */
export function wochentagsVerteilung(eintraege: StatistikEintrag[]): Array<{ tag: string; anzahl: number }> {
  const tage: Array<Set<string>> = WOCHENTAGE_KURZ.map(() => new Set<string>());
  for (const e of eintraege) {
    const s = tagSchluessel(e.datum);
    if (!s) continue;
    tage[(e.datum.getDay() + 6) % 7].add(s);
  }
  return WOCHENTAGE_KURZ.map((tag, i) => ({ tag, anzahl: tage[i].size }));
}

// ---------- Zeitraum ----------

export interface ZeitraumBereich {
  /** "JJJJ-MM-TT" oder null (offen) */
  von: string | null;
  bis: string | null;
}

export const ZEITRAUM_STANDARD = '12monate';

function deDatum(schluessel: string): string {
  return `${schluessel.slice(8, 10)}.${schluessel.slice(5, 7)}.${schluessel.slice(0, 4)}`;
}

export function zeitraumBereich(wert: string, jetzt: Date = new Date()): ZeitraumBereich {
  const heute = tagSchluessel(jetzt);
  if (wert === '30tage') {
    const d = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() - 30, 12);
    return { von: tagSchluessel(d), bis: heute };
  }
  if (wert === '12monate') {
    return { von: tagSchluessel(subMonths(new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate(), 12), 12)), bis: heute };
  }
  const m = wert.match(/^jahr:(\d{4})$/);
  if (m) return { von: `${m[1]}-01-01`, bis: `${m[1]}-12-31` };
  return { von: null, bis: null };
}

export function zeitraumOptionen(eintraege: StatistikEintrag[], jetzt: Date = new Date()): Array<{ value: string; label: string }> {
  const heute = deDatum(tagSchluessel(jetzt));
  const b30 = zeitraumBereich('30tage', jetzt);
  const b12 = zeitraumBereich('12monate', jetzt);
  const jahre = [...new Set(eintraege.map(e => e.datum.getFullYear()).filter(j => Number.isFinite(j)))].sort((a, b) => b - a);
  return [
    { value: '30tage', label: `Letzte 30 Tage (${deDatum(b30.von as string)} – ${heute})` },
    { value: '12monate', label: `Letzte 12 Monate (${deDatum(b12.von as string)} – ${heute})` },
    ...jahre.map(j => ({ value: `jahr:${j}`, label: `Jahr ${j} (01.01. – 31.12.${j})` })),
    { value: 'alle', label: 'Alle Einträge' },
  ];
}

export function filterZeitraum<T extends Pick<StatistikEintrag, 'datum'>>(eintraege: T[], wert: string, jetzt: Date = new Date()): T[] {
  const { von, bis } = zeitraumBereich(wert, jetzt);
  if (von === null && bis === null) return eintraege;
  return eintraege.filter(e => {
    const t = tagSchluessel(e.datum);
    if (!t) return false;
    return (von === null || t >= von) && (bis === null || t <= bis);
  });
}

/** Gruppen, die im (bereits zeitlich gefilterten) Bestand vorkommen, für das Disziplin-Dropdown. */
export function gruppenOptionen(eintraege: StatistikEintrag[]): Array<{ value: string; label: string }> {
  return gruppiere(eintraege)
    .map(g => ({ value: g.schluessel, label: g.label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'de'));
}

export function filterGruppe<T extends Pick<StatistikEintrag, 'disziplin' | 'schussAnzahl'>>(eintraege: T[], schluessel: string): T[] {
  return schluessel === 'alle' ? eintraege : eintraege.filter(e => gruppenSchluessel(e) === schluessel);
}
