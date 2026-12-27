// src/lib/rwk/doppelstart.ts
// Doppelstart-Prüfung (RWK-Ordnung §7): Ein Schütze, der in mehreren Vereinen ist, darf pro Disziplin
// nur für EINEN Verein starten. In der App hat jeder Verein einen eigenen Schützen-Eintrag, daher wird
// die Person über die Nummern oder über Name + Geburtsjahr wiedererkannt. Reine Logik, ohne Datenbank.

export interface DoppelstartSchuetze {
  id: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  birthYear?: number | string | null;
  mitgliedsnummer?: string | number | null;
  verbandsnummer?: string | number | null;
  clubId?: string;
}

export interface DoppelstartMannschaft {
  id: string;
  name?: string;
  clubId?: string;
  leagueType?: string;
  shooterIds?: string[];
}

export interface DoppelstartTreffer {
  /** Mannschaft des anderen Vereins, in der dieselbe Person steht */
  teamId: string;
  mannschaft: string;
  clubId: string;
  /** Disziplin (Liga-Typ, z. B. LGA, KK) der anderen Mannschaft */
  leagueType: string;
  /** true = über die Verbands-/Mitgliedsnummer sicher dieselbe Person, false = nur Name und Geburtsjahr gleich */
  sicher: boolean;
}

const nr = (v: unknown) => String(v ?? '').trim().replace(/^0(?=\d{8}$)/, '');
const text = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

function nameSchluessel(s: DoppelstartSchuetze): string {
  const voll = s.firstName || s.lastName ? `${s.firstName || ''} ${s.lastName || ''}` : s.name || '';
  return text(voll);
}

function nummern(s: DoppelstartSchuetze): string[] {
  return [nr(s.mitgliedsnummer), nr(s.verbandsnummer)].filter((x) => x.length >= 7);
}

/** Ist das dieselbe Person? 'sicher' über eine gemeinsame Nummer, 'vermutlich' über Name + Geburtsjahr. */
export function gleichePerson(a: DoppelstartSchuetze, b: DoppelstartSchuetze): 'sicher' | 'vermutlich' | null {
  const na = nummern(a);
  if (na.length && nummern(b).some((x) => na.includes(x))) return 'sicher';
  const ka = nameSchluessel(a);
  if (!ka || ka !== nameSchluessel(b)) return null;
  const ja = Number(a.birthYear) || 0;
  const jb = Number(b.birthYear) || 0;
  if (ja && jb && ja !== jb) return null; // gleicher Name, anderer Jahrgang: andere Person
  return 'vermutlich';
}

/**
 * Für jeden Schützen des eigenen Vereins: Mannschaften ANDERER Vereine (im selben Jahr),
 * in denen dieselbe Person steht. Ergebnis: eigene Schützen-ID -> Treffer.
 */
export function findeDoppelstarts(
  eigeneSchuetzen: DoppelstartSchuetze[],
  fremdeMannschaften: DoppelstartMannschaft[],
  fremdeSchuetzen: DoppelstartSchuetze[],
  eigenerVerein: string
): Record<string, DoppelstartTreffer[]> {
  const fremdNachId = new Map(fremdeSchuetzen.map((s) => [s.id, s]));
  const ergebnis: Record<string, DoppelstartTreffer[]> = {};
  for (const m of fremdeMannschaften) {
    if (!m.clubId || m.clubId === eigenerVerein) continue;
    for (const fid of m.shooterIds || []) {
      const fremd = fremdNachId.get(fid);
      if (!fremd) continue;
      for (const eigen of eigeneSchuetzen) {
        if (eigen.id === fremd.id) continue;
        const art = gleichePerson(eigen, fremd);
        if (!art) continue;
        (ergebnis[eigen.id] ||= []).push({
          teamId: m.id,
          mannschaft: m.name || 'Mannschaft',
          clubId: m.clubId,
          leagueType: m.leagueType || '',
          sicher: art === 'sicher',
        });
      }
    }
  }
  return ergebnis;
}
