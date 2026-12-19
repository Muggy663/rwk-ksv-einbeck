// src/lib/km/mannschaft-bearbeiten.ts
// Auswahl der Schützen, die einer KM-Mannschaft hinzugefügt werden dürfen.
// Nutzt dieselben Mannschaftsregeln wie die automatische Generierung (ermittleRegelGruppe).
// Vorher prüfte die Bearbeiten-Seite mit eigenen, vereinfachten Regeln. Dadurch ließ sich z. B. ein
// gerade entfernter Schütze nicht wieder hinzufügen, obwohl der Generator ihn selbst ins Team gesetzt hatte.
import { ermittleRegelGruppe } from './mannschaftsregeln';

/** Gruppe, in der eine Einzelklasse bei dieser Disziplin startet (wie bei der Generierung). */
export function mannschaftsGruppe(spoNummer: string | undefined, klasse: string): string {
  const regel = ermittleRegelGruppe(spoNummer || '', klasse);
  return regel.art === 'gruppe' ? regel.name : klasse;
}

const klasseUnbekannt = (k: string | undefined | null): boolean => !k || k === 'Unbekannt';

/**
 * Passt der Kandidat zu den Schützen im Team? Ohne Teammitglieder oder bei fehlender Klasse
 * wird nicht blockiert (fehlende Daten sind kein Ausschlussgrund).
 */
export function passtZurMannschaft(spoNummer: string | undefined, teamKlassen: string[], kandidatKlasse: string): boolean {
  if (klasseUnbekannt(kandidatKlasse)) return true;
  const bekannt = teamKlassen.filter(k => !klasseUnbekannt(k));
  if (bekannt.length === 0) return true;
  const gruppen = new Set(bekannt.map(k => mannschaftsGruppe(spoNummer, k)));
  return gruppen.has(mannschaftsGruppe(spoNummer, kandidatKlasse));
}

interface MitId { id: string }
export interface KandidatenEingabe<S extends MitId> {
  mannschaft: { id: string; vereinId?: string; clubId?: string; disziplinId: string; schuetzenIds: string[] };
  /** Alle Mannschaften der Saison (für "schon in anderer Mannschaft"). */
  mannschaften: Array<{ id: string; disziplinId: string; schuetzenIds: string[] }>;
  schuetzen: S[];
  /** Meldungen der Saison */
  meldungen: Array<{ schuetzeId: string; disziplinId: string }>;
  spoNummer: string | undefined;
  /** Einzelklasse eines Schützen in dieser Disziplin */
  klasseVon: (s: S) => string;
  /** Verein des Schützen (getShooterClubId) */
  vereinVon: (s: S) => string | undefined;
}
export interface Kandidaten<S> {
  /** Passen nach den Mannschaftsregeln */
  passend: S[];
  /** Gemeldet und frei, aber andere Mannschaftsgruppe */
  andereKlasse: S[];
}

export function ermittleKandidaten<S extends MitId>(e: KandidatenEingabe<S>): Kandidaten<S> {
  const teamVerein = e.mannschaft.vereinId || e.mannschaft.clubId;
  const imTeam = new Set(e.mannschaft.schuetzenIds);
  const inAnderem = new Set<string>();
  for (const m of e.mannschaften) {
    if (m.id !== e.mannschaft.id && m.disziplinId === e.mannschaft.disziplinId) m.schuetzenIds.forEach(id => inAnderem.add(id));
  }
  const gemeldet = new Set(e.meldungen.filter(m => m.disziplinId === e.mannschaft.disziplinId).map(m => m.schuetzeId));
  const teamKlassen = e.schuetzen.filter(s => imTeam.has(s.id)).map(e.klasseVon);

  const frei = e.schuetzen.filter(s =>
    !imTeam.has(s.id) &&
    gemeldet.has(s.id) &&
    !inAnderem.has(s.id) &&
    (!teamVerein || e.vereinVon(s) === teamVerein)
  );
  const sortiert = [...frei].sort((a, b) => e.klasseVon(a).localeCompare(e.klasseVon(b), 'de'));
  return {
    passend: sortiert.filter(s => passtZurMannschaft(e.spoNummer, teamKlassen, e.klasseVon(s))),
    andereKlasse: sortiert.filter(s => !passtZurMannschaft(e.spoNummer, teamKlassen, e.klasseVon(s))),
  };
}

export const MANNSCHAFT_MAX_SCHUETZEN = 3;
