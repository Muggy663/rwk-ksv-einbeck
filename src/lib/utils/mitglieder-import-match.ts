// Reine Abgleich-Logik für den Mitcom-Mitgliederimport (ohne Datenbankzugriff, testbar).
// Ein Name allein ist kein sicherer Treffer: nur Verbandsnummer oder Name + Geburtsjahr gelten als sicher.
// Alles andere wird als "unklar" markiert und NICHT überschrieben.

export interface ImportShooterRef {
  id: string;
  firstName?: string;
  lastName?: string;
  mitgliedsnummer?: string;
  birthYear?: number | null;
}

export interface ShooterIndex {
  byMitgliedsnummer: Map<string, ImportShooterRef>;
  byName: Map<string, ImportShooterRef[]>;
}

export type MatchType = 'mitgliedsnummer' | 'name' | 'unklar' | 'neu';

export interface MatchResult {
  matchType: MatchType;
  matchedShooterId?: string;
  /** Erklärung bei 'unklar' */
  hinweis?: string;
}

export function nameKey(vorname: string, nachname: string): string {
  return `${(vorname || '').trim()} ${(nachname || '').trim()}`.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function buildShooterIndex(shooters: ImportShooterRef[]): ShooterIndex {
  const byMitgliedsnummer = new Map<string, ImportShooterRef>();
  const byName = new Map<string, ImportShooterRef[]>();
  for (const s of shooters) {
    const nr = (s.mitgliedsnummer || '').trim();
    if (nr) byMitgliedsnummer.set(nr, s);
    const key = nameKey(s.firstName || '', s.lastName || '');
    if (key.length > 1) {
      const list = byName.get(key) ?? [];
      list.push(s);
      byName.set(key, list);
    }
  }
  return { byMitgliedsnummer, byName };
}

export function matchMember(
  member: { vorname: string; nachname: string; mitgliedsnummer: string; geburtsjahr: number | null },
  index: ShooterIndex
): MatchResult {
  const nr = (member.mitgliedsnummer || '').trim();
  if (nr) {
    const hit = index.byMitgliedsnummer.get(nr);
    if (hit) return { matchType: 'mitgliedsnummer', matchedShooterId: hit.id };
  }

  const kandidaten = index.byName.get(nameKey(member.vorname, member.nachname)) ?? [];
  if (kandidaten.length === 0) return { matchType: 'neu' };

  // Kandidaten mit abweichender Verbandsnummer sind eine andere Person
  const moegliche = kandidaten.filter(k => !k.mitgliedsnummer || !nr || k.mitgliedsnummer.trim() === nr);
  if (moegliche.length === 0) {
    return { matchType: 'unklar', hinweis: 'Gleicher Name, aber andere Verbandsnummer' };
  }
  if (!member.geburtsjahr) {
    return { matchType: 'unklar', hinweis: 'Gleicher Name, Geburtsjahr in der Datei fehlt' };
  }
  const mitJahr = moegliche.filter(k => k.birthYear === member.geburtsjahr);
  if (mitJahr.length === 1) return { matchType: 'name', matchedShooterId: mitJahr[0].id };
  if (mitJahr.length > 1) return { matchType: 'unklar', hinweis: 'Mehrere Schützen mit gleichem Namen und Geburtsjahr' };
  return { matchType: 'unklar', hinweis: 'Gleicher Name, aber Geburtsjahr fehlt oder weicht ab' };
}
