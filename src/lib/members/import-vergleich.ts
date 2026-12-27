// Mitcom-Import: Einlesen, Zuordnen, Vergleichen und Schreibplan (reine Funktionen, ohne Datenbankzugriff).
// Grundsatz: Nichts Vorhandenes wird still überschrieben. Jede Abweichung wird gezeigt und vom Nutzer
// bestätigt oder übersprungen. Leere Felder dürfen standardmäßig gefüllt werden.
import { buildShooterIndex, matchMember } from '@/lib/utils/mitglieder-import-match';
import { istGueltigesGeburtsjahr, geburtsjahrHinweis, normalisiereName } from '@/lib/members/stammdaten';

export type Geschlecht = 'male' | 'female' | 'unknown';

export type FeldName = 'firstName' | 'lastName' | 'birthYear' | 'gender' | 'mitgliedsnummer' | 'verbandsnummer' | 'email' | 'telefon';

export const FELD_LABELS: Record<FeldName, string> = {
  firstName: 'Vorname',
  lastName: 'Nachname',
  birthYear: 'Geburtsjahr',
  gender: 'Geschlecht',
  mitgliedsnummer: 'Mitgliedsnummer',
  verbandsnummer: 'Verbandsnummer',
  email: 'E-Mail',
  telefon: 'Telefon',
};

export const FELD_REIHENFOLGE: FeldName[] = ['firstName', 'lastName', 'birthYear', 'gender', 'mitgliedsnummer', 'verbandsnummer', 'email', 'telefon'];

/** Eine Zeile aus der Mitcom-Datei, bereits bereinigt. */
export interface ImportDatensatz {
  /** Zeilennummer in der Excel-Datei (1 = Kopfzeile) */
  zeile: number;
  vorname: string;
  nachname: string;
  /** Vereins-Mitgliedsnummer (Mitcom-Spalte "Mitgliedsnummer"), ohne führende 0 */
  mitgliedsnummer: string;
  /** Verbandsnummer der Person (vom Erstverein), nur zum Wiedererkennen bestehender Einträge */
  verbandsnummer?: string;
  geburtsjahr: number | null;
  geschlecht: Geschlecht;
  email: string;
  telefon: string;
  /** Zeile kann nicht importiert werden (Grund auf Deutsch) */
  fehler?: string;
  /** Zeile wird bewusst nicht importiert (z. B. inaktiv, anderer Verein) */
  ueberspringenGrund?: string;
}

export interface BestehendesMitglied {
  id: string;
  firstName?: string;
  lastName?: string;
  mitgliedsnummer?: string;
  verbandsnummer?: string;
  birthYear?: number | string | null;
  gender?: string;
  email?: string;
  telefon?: string;
  isActive?: boolean;
}

export type ImportStatus = 'neu' | 'unveraendert' | 'abweichungen' | 'war_geloescht' | 'unklar' | 'fehler' | 'uebersprungen';

export interface FeldAenderung {
  feld: FeldName;
  label: string;
  alt: string;
  neu: string;
  /** fuellen = altes Feld war leer; abweichung = altes Feld hat einen anderen Wert */
  art: 'fuellen' | 'abweichung';
}

export interface VorschauZeile {
  index: number;
  datensatz: ImportDatensatz;
  status: ImportStatus;
  /** Erklärung (Fehler, Übersprungen, Unklar) */
  grund?: string;
  /** Sicher zugeordnetes bestehendes Mitglied */
  zielId?: string;
  /** Mögliche Treffer bei "unklar" */
  kandidatenIds?: string[];
  /** Unterschiede zum zugeordneten Mitglied (leer bei unklar: hängt von der Auswahl ab) */
  aenderungen: FeldAenderung[];
}

// ---------------------------------------------------------------- Einlesen

/** Mitgliedsnummer wie im ganzen Projekt: höchstens eine führende 0 entfernen. */
export function normalisiereMitgliedsnummer(v: unknown): string {
  const s = String(v ?? '').trim();
  return s.startsWith('0') ? s.slice(1) : s;
}

export function normalisiereGeschlecht(v: unknown): Geschlecht {
  if (v === null || v === undefined) return 'unknown';
  const g = String(v).toLowerCase().trim();
  if (g === 'männlich' || g === 'm' || g === 'male' || g === 'herr') return 'male';
  if (g === 'weiblich' || g === 'w' || g === 'female' || g === 'frau') return 'female';
  return 'unknown';
}

export type GeburtsjahrErgebnis = { jahr: number | null; fehler?: string };

/**
 * Geburtsjahr aus einer Excel-Zelle (Datum als Seriennummer, Text mit Datum oder nur das Jahr).
 * Leer = kein Jahr, kein Fehler. Ungültiges wird NICHT verworfen, sondern als Fehler gemeldet.
 */
export function parseGeburtsjahr(value: unknown, jetzt: Date = new Date()): GeburtsjahrErgebnis {
  if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
    return { jahr: null };
  }
  let jahr: number | null = null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { jahr: null, fehler: 'Geburtsdatum nicht lesbar' };
    // Kleine Zahlen sind ein Jahr, große eine Excel-Seriennummer (Tage seit 1900)
    jahr = value <= 3000 ? Math.trunc(value) : new Date(Math.round((value - 25569) * 86400 * 1000)).getUTCFullYear();
  } else if (value instanceof Date) {
    jahr = value.getUTCFullYear();
  } else {
    const m = String(value).match(/(\d{4})/);
    if (!m) return { jahr: null, fehler: `Geburtsdatum "${String(value).trim()}" nicht lesbar` };
    jahr = parseInt(m[1], 10);
  }
  if (!istGueltigesGeburtsjahr(jahr, jetzt)) {
    return { jahr: null, fehler: `Geburtsjahr ${jahr} ist ungültig. ${geburtsjahrHinweis(jetzt)}` };
  }
  return { jahr };
}

/**
 * Prüft, ob eine Mitcom-Datei zum gewählten Verein gehört. Die Stellen 2 bis 4 der Nummer (80170131 -> 017)
 * sind die Vereinsnummer des Erstvereins. Doppelmitglieder haben eine fremde Nummer, das ist normal.
 * Hat aber nicht einmal die Hälfte der Nummern die eigene Vereinsnummer, ist es die Liste eines anderen Vereins.
 * Rückgabe: Fehlertext oder null.
 */
export function falscheVereinsdatei(nummern: string[], vereinsnummer?: string): string | null {
  if (!vereinsnummer) return null;
  const lang = nummern.filter((n) => n && n.length >= 7);
  if (lang.length < 3) return null;
  const eigene = lang.filter((n) => n.slice(1, 4) === vereinsnummer).length;
  if (eigene * 2 >= lang.length) return null;
  return `Diese Datei gehört offenbar zu einem anderen Verein: nur ${eigene} von ${lang.length} Mitgliedsnummern haben die Vereinsnummer ${vereinsnummer}. Bitte die Mitcom-Liste des richtigen Vereins nehmen.`;
}

export interface LeseOptionen {
  /** Vereinsnummer des Zielvereins (z. B. "017"); leer = Prüfung auf fremde Vereine aus */
  vereinsnummer?: string;
  jetzt?: Date;
}

export type LeseErgebnis = { ok: true; datensaetze: ImportDatensatz[] } | { ok: false; fehler: string };

function zelle(row: any[], idx: number): string {
  if (idx < 0) return '';
  const v = row[idx];
  return v === null || v === undefined ? '' : String(v).trim();
}

/** Liest die Zeilen der Mitcom-Excel (Array von Zeilen, erste Zeile = Kopf). */
export function leseMitcomZeilen(rows: any[][], opt: LeseOptionen = {}): LeseErgebnis {
  if (!Array.isArray(rows) || rows.length < 2) {
    return { ok: false, fehler: 'Die Datei enthält keine Mitglieder (weniger als zwei Zeilen).' };
  }
  const finde = (kopf: any[], name: string) =>
    kopf.findIndex((h) => h !== null && h !== undefined && String(h).toLowerCase().includes(name.toLowerCase()));

  // Kopfzeile: erste der ersten zehn Zeilen mit "Nachname" und "Vorname"
  let kopfIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const kopf = rows[i] || [];
    if (finde(kopf, 'Nachname') >= 0 && finde(kopf, 'Vorname') >= 0) {
      kopfIdx = i;
      break;
    }
  }
  if (kopfIdx < 0) {
    return {
      ok: false,
      fehler: 'Die Spalten "Nachname" und "Vorname" wurden nicht gefunden. Bitte nimm die Excel-Datei direkt aus Mitcom.',
    };
  }
  const kopf = rows[kopfIdx] as any[];
  const idx = {
    nachname: finde(kopf, 'Nachname'),
    vorname: finde(kopf, 'Vorname'),
    verband: finde(kopf, 'Verbandsnummer'),
    // Vereins-Mitgliedsnummer: genau diese Spalte (nicht "DSA-Mitglied-Nr.")
    mitglied: kopf.findIndex((h) => h !== null && h !== undefined && String(h).trim().toLowerCase() === 'mitgliedsnummer'),
    geburt: finde(kopf, 'Geburtsdatum'),
    geschlecht: finde(kopf, 'Geschlecht'),
    status: finde(kopf, 'Status'),
    email: finde(kopf, 'E-Mail Privat'),
    telefon: finde(kopf, 'Telefon Privat'),
  };

  const datensaetze: ImportDatensatz[] = [];
  for (let i = kopfIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c: any) => c === null || c === undefined || String(c).trim() === '')) continue;

    const nachname = normalisiereName(zelle(row, idx.nachname));
    const vorname = normalisiereName(zelle(row, idx.vorname));
    if (nachname === 'Nachname' && vorname === 'Vorname') continue; // wiederholte Kopfzeile
    // Doppelmitglieder: Die Verbandsnummer stammt vom Erstverein (z. B. 080010019), die Spalte
    // "Mitgliedsnummer" enthält die Nummer im eigenen Verein (80170118). Die eigene Nummer gilt.
    const verbandsnummer = normalisiereMitgliedsnummer(zelle(row, idx.verband));
    const mitgliedsnummer = normalisiereMitgliedsnummer(zelle(row, idx.mitglied)) || verbandsnummer;
    const status = idx.status >= 0 ? zelle(row, idx.status) : 'Aktiv';

    const d: ImportDatensatz = {
      zeile: i + 1,
      vorname,
      nachname,
      mitgliedsnummer,
      ...(verbandsnummer && verbandsnummer !== mitgliedsnummer ? { verbandsnummer } : {}),
      geburtsjahr: null,
      geschlecht: normalisiereGeschlecht(idx.geschlecht >= 0 ? row[idx.geschlecht] : null),
      email: zelle(row, idx.email),
      telefon: zelle(row, idx.telefon),
    };

    if (!vorname || !nachname) {
      d.fehler = !vorname && !nachname ? 'Vor- und Nachname fehlen.' : !vorname ? 'Der Vorname fehlt.' : 'Der Nachname fehlt.';
      datensaetze.push(d);
      continue;
    }

    // Eine fremde Vereinsnummer ist KEIN Grund zum Überspringen: Die Verbandsnummer gehört zur Person und
    // stammt vom Erstverein. Doppelmitglieder stehen deshalb mit der Nummer z. B. aus Avendshausen (001)
    // in der Einbecker Liste. Ob die Datei zum Verein passt, wird unten für die ganze Datei geprüft.
    if (status.toLowerCase() !== 'aktiv') {
      d.ueberspringenGrund = 'In Mitcom nicht aktiv.';
      datensaetze.push(d);
      continue;
    }

    const g = parseGeburtsjahr(idx.geburt >= 0 ? row[idx.geburt] : null, opt.jetzt);
    d.geburtsjahr = g.jahr;
    if (g.fehler) d.fehler = g.fehler;
    datensaetze.push(d);
  }

  if (datensaetze.length === 0) return { ok: false, fehler: 'In der Datei wurden keine Mitglieder gefunden.' };
  const falsch = falscheVereinsdatei(datensaetze.map((x) => x.mitgliedsnummer), opt.vereinsnummer);
  if (falsch) return { ok: false, fehler: falsch };
  return { ok: true, datensaetze };
}

// ---------------------------------------------------------------- Vergleich

function geschlechtText(g: unknown): string {
  return g === 'male' ? 'männlich' : g === 'female' ? 'weiblich' : '';
}

function jahrVon(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Unterschiede zwischen Datei und bestehendem Mitglied. Leere Werte aus der Datei zählen nicht
 * als Änderung (der Import löscht nie etwas). Ist das alte Feld leer, ist es "fuellen".
 */
export function berechneAenderungen(d: ImportDatensatz, b: BestehendesMitglied): FeldAenderung[] {
  const ergebnis: FeldAenderung[] = [];
  const add = (feld: FeldName, alt: string, neu: string, gleich: boolean) => {
    if (!neu || gleich) return;
    ergebnis.push({ feld, label: FELD_LABELS[feld], alt, neu, art: alt ? 'abweichung' : 'fuellen' });
  };

  const altVor = normalisiereName(b.firstName);
  add('firstName', altVor, d.vorname, altVor === d.vorname);
  const altNach = normalisiereName(b.lastName);
  add('lastName', altNach, d.nachname, altNach === d.nachname);

  const altJahr = jahrVon(b.birthYear);
  add('birthYear', altJahr ? String(altJahr) : '', d.geburtsjahr ? String(d.geburtsjahr) : '', altJahr === d.geburtsjahr);

  const altG = geschlechtText(b.gender);
  add('gender', altG, geschlechtText(d.geschlecht), altG === geschlechtText(d.geschlecht));

  const altNr = normalisiereMitgliedsnummer(b.mitgliedsnummer);
  add('mitgliedsnummer', altNr, d.mitgliedsnummer, altNr === d.mitgliedsnummer);
  // Verbandsnummer nur bei Doppelmitgliedern (weicht von der Vereinsnummer ab)
  const altVerband = normalisiereMitgliedsnummer(b.verbandsnummer);
  add('verbandsnummer', altVerband, d.verbandsnummer || '', altVerband === (d.verbandsnummer || ''));

  const altMail = (b.email || '').trim();
  add('email', altMail, d.email, altMail.toLowerCase() === d.email.toLowerCase());

  const altTel = (b.telefon || '').trim();
  add('telefon', altTel, d.telefon, altTel.replace(/\s+/g, '') === d.telefon.replace(/\s+/g, ''));

  return ergebnis;
}

function anzeigeName(d: ImportDatensatz): string {
  return `${d.vorname} ${d.nachname}`.trim() || `Zeile ${d.zeile}`;
}

/** Ordnet alle Datensätze den bestehenden Mitgliedern zu und bestimmt den Status je Zeile. */
export function ordneZu(datensaetze: ImportDatensatz[], bestehende: BestehendesMitglied[]): VorschauZeile[] {
  const index = buildShooterIndex(
    bestehende.map((b) => ({
      id: b.id,
      firstName: b.firstName,
      lastName: b.lastName,
      mitgliedsnummer: normalisiereMitgliedsnummer(b.mitgliedsnummer) || undefined,
      birthYear: jahrVon(b.birthYear),
    }))
  );
  const byId = new Map(bestehende.map((b) => [b.id, b]));
  const gesehen = new Map<string, number>(); // Schlüssel → Zeilennummer in der Datei

  return datensaetze.map((d, i): VorschauZeile => {
    const basis = { index: i, datensatz: d, aenderungen: [] as FeldAenderung[] };
    if (d.fehler) return { ...basis, status: 'fehler', grund: d.fehler };
    if (d.ueberspringenGrund) return { ...basis, status: 'uebersprungen', grund: d.ueberspringenGrund };

    const match = matchMember(
      { vorname: d.vorname, nachname: d.nachname, mitgliedsnummer: d.mitgliedsnummer, geburtsjahr: d.geburtsjahr, weitereNummern: d.verbandsnummer ? [d.verbandsnummer] : [] },
      index
    );

    if (match.matchType === 'unklar') {
      return { ...basis, status: 'unklar', grund: match.hinweis, kandidatenIds: match.kandidatenIds ?? [] };
    }

    const schluessel = match.matchedShooterId
      ? `id:${match.matchedShooterId}`
      : d.mitgliedsnummer
        ? `nr:${d.mitgliedsnummer}`
        : `name:${d.vorname.toLowerCase()}|${d.nachname.toLowerCase()}|${d.geburtsjahr ?? ''}`;
    const frueher = gesehen.get(schluessel);
    if (frueher !== undefined) {
      return { ...basis, status: 'fehler', grund: `Steht in der Datei mehrfach (gleiche Person wie Zeile ${frueher}).` };
    }
    gesehen.set(schluessel, d.zeile);

    if (!match.matchedShooterId) return { ...basis, status: 'neu' };

    const b = byId.get(match.matchedShooterId);
    if (!b) return { ...basis, status: 'unklar', grund: 'Zugeordnetes Mitglied nicht gefunden.', kandidatenIds: [] };
    const aenderungen = berechneAenderungen(d, b);
    const status: ImportStatus = b.isActive === false ? 'war_geloescht' : aenderungen.length === 0 ? 'unveraendert' : 'abweichungen';
    return { ...basis, status, zielId: b.id, aenderungen };
  });
}

// ---------------------------------------------------------------- Entscheidungen und Schreibplan

/** Wert für die Auswahl bei "unklar": als neue Person anlegen. */
export const NEU_ANLEGEN = '__neu__';

export interface Entscheidung {
  /** Nur bei "unklar": ID eines Kandidaten, NEU_ANLEGEN oder leer (überspringen). */
  auswahlId?: string;
  /** Nur bei "war gelöscht" (oder gelöschtem Kandidaten): ausdrückliche Zustimmung zur Wiederaktivierung. */
  reaktivieren?: boolean;
  /** Je Feld: true = übernehmen. Fehlt der Eintrag, gilt der Standard (nur leere Felder füllen). */
  felder?: Partial<Record<FeldName, boolean>>;
}

/** Standard je Feld: leeres Feld füllen = übernehmen, abweichender Wert = überspringen. */
export function standardUebernehmen(a: FeldAenderung): boolean {
  return a.art === 'fuellen';
}

export function istFeldUebernommen(a: FeldAenderung, e?: Entscheidung): boolean {
  const v = e?.felder?.[a.feld];
  return v === undefined ? standardUebernehmen(a) : v;
}

/** Das für eine Zeile maßgebliche bestehende Mitglied (bei "unklar" die Auswahl). */
export function zielFuerZeile(z: VorschauZeile, e: Entscheidung | undefined, byId: Map<string, BestehendesMitglied>): BestehendesMitglied | null {
  const id = z.status === 'unklar' ? e?.auswahlId : z.zielId;
  if (!id || id === NEU_ANLEGEN) return null;
  return byId.get(id) ?? null;
}

/** Änderungen einer Zeile, abhängig vom Ziel (bei "unklar" je nach Auswahl). */
export function aenderungenFuerZeile(z: VorschauZeile, e: Entscheidung | undefined, byId: Map<string, BestehendesMitglied>): FeldAenderung[] {
  if (z.status !== 'unklar') return z.aenderungen;
  const ziel = zielFuerZeile(z, e, byId);
  return ziel ? berechneAenderungen(z.datensatz, ziel) : [];
}

export interface Schreibung {
  zeilenIndex: number;
  name: string;
  /** Nur bei Änderungen: ID des bestehenden Mitglieds */
  id?: string;
  /** Anzahl geänderter Felder (nur zur Anzeige) */
  felder: FeldName[];
  reaktiviert: boolean;
  /** Daten für POST bzw. PATCH /api/members */
  daten: Record<string, any>;
}

export interface Zeilenhinweis {
  zeilenIndex: number;
  name: string;
  grund: string;
}

export interface Schreibplan {
  neu: Schreibung[];
  aenderungen: Schreibung[];
  uebersprungen: Zeilenhinweis[];
  fehler: Zeilenhinweis[];
  unveraendert: number;
}

/** Aus Vorschau und Entscheidungen wird der Plan, was genau geschrieben wird. */
export function erstelleSchreibplan(
  zeilen: VorschauZeile[],
  entscheidungen: Record<number, Entscheidung | undefined>,
  bestehende: BestehendesMitglied[],
  clubId: string
): Schreibplan {
  const byId = new Map(bestehende.map((b) => [b.id, b]));
  const plan: Schreibplan = { neu: [], aenderungen: [], uebersprungen: [], fehler: [], unveraendert: 0 };

  for (const z of zeilen) {
    const d = z.datensatz;
    const name = anzeigeName(d);
    const e = entscheidungen[z.index];
    const hinweis = (grund: string): Zeilenhinweis => ({ zeilenIndex: z.index, name, grund });

    if (z.status === 'fehler') {
      plan.fehler.push(hinweis(z.grund || 'Unbekannter Fehler.'));
      continue;
    }
    if (z.status === 'uebersprungen') {
      plan.uebersprungen.push(hinweis(z.grund || 'Übersprungen.'));
      continue;
    }
    if (z.status === 'unveraendert') {
      plan.unveraendert++;
      continue;
    }

    const neuAnlegen = z.status === 'neu' || (z.status === 'unklar' && e?.auswahlId === NEU_ANLEGEN);
    if (neuAnlegen) {
      const daten: Record<string, any> = {
        firstName: d.vorname,
        lastName: d.nachname,
        clubId,
        gender: d.geschlecht,
        source: 'mitcom_import',
      };
      if (d.geburtsjahr !== null) daten.birthYear = d.geburtsjahr;
      if (d.mitgliedsnummer) daten.mitgliedsnummer = d.mitgliedsnummer;
      if (d.verbandsnummer) daten.verbandsnummer = d.verbandsnummer;
      if (d.email) daten.email = d.email;
      if (d.telefon) daten.telefon = d.telefon;
      plan.neu.push({ zeilenIndex: z.index, name, felder: [], reaktiviert: false, daten });
      continue;
    }

    const ziel = zielFuerZeile(z, e, byId);
    if (!ziel) {
      plan.uebersprungen.push(hinweis(z.status === 'unklar' ? 'Unklar, nicht zugeordnet.' : 'Kein Mitglied gefunden.'));
      continue;
    }

    const ausgeloescht = ziel.isActive === false;
    if (ausgeloescht && !e?.reaktivieren) {
      plan.uebersprungen.push(hinweis('War gelöscht und wird nicht wieder aktiviert.'));
      continue;
    }

    const alle = aenderungenFuerZeile(z, e, byId);
    const gewaehlt = alle.filter((a) => istFeldUebernommen(a, e));
    const reaktiviert = ausgeloescht && !!e?.reaktivieren;
    if (gewaehlt.length === 0 && !reaktiviert) {
      plan.uebersprungen.push(hinweis(alle.length === 0 ? 'Keine Änderungen.' : 'Alle Abweichungen übersprungen.'));
      continue;
    }

    const daten: Record<string, any> = {};
    const hat = (f: FeldName) => gewaehlt.some((a) => a.feld === f);
    if (hat('firstName') || hat('lastName')) {
      daten.firstName = hat('firstName') ? d.vorname : normalisiereName(ziel.firstName);
      daten.lastName = hat('lastName') ? d.nachname : normalisiereName(ziel.lastName);
    }
    if (hat('birthYear')) daten.birthYear = d.geburtsjahr;
    if (hat('gender')) daten.gender = d.geschlecht;
    if (hat('mitgliedsnummer')) daten.mitgliedsnummer = d.mitgliedsnummer;
    if (hat('verbandsnummer')) daten.verbandsnummer = d.verbandsnummer;
    if (hat('email')) daten.email = d.email;
    if (hat('telefon')) daten.telefon = d.telefon;
    if (reaktiviert) daten.reaktivieren = true;

    plan.aenderungen.push({ zeilenIndex: z.index, name, id: ziel.id, felder: gewaehlt.map((a) => a.feld), reaktiviert, daten });
  }
  return plan;
}

