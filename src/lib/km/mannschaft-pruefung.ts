// src/lib/km/mannschaft-pruefung.ts
// Reine Regelprüfung für Schützen, die einer KM-Mannschaft NEU hinzugefügt werden (Daten rein, Ergebnis raus).
// Entfernen ist immer erlaubt, damit alte fehlerhafte Mannschaften reparierbar bleiben.
import { getShooterClubId } from '@/lib/utils/altersklassen';
import { MANNSCHAFT_MAX_SCHUETZEN, mannschaftsGruppe, passtZurMannschaft } from './mannschaft-bearbeiten';
import { schuetzeName } from './mannschaft-plan';

export interface PruefTeam {
  id?: string;
  vereinId: string;
  disziplinId: string;
  /** Schützen vor der Änderung (bei neuer Mannschaft leer). */
  schuetzenIds: string[];
}

export interface PruefSchuetze {
  id: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  clubId?: string;
  kmClubId?: string;
  [key: string]: unknown;
}

export interface PruefMeldung {
  schuetzeId: string;
  disziplinId: string;
  saisonId?: string;
  altersklasse?: string | null;
}

export interface PruefAndereMannschaft {
  id: string;
  name?: string;
  disziplinId: string;
  schuetzenIds?: string[];
}

export interface PruefEingabe {
  team: PruefTeam;
  saisonId: string;
  /** Gewünschte vollständige Schützenliste der Mannschaft. */
  neueIds: string[];
  /** Admin/KM-Orga: Gruppen-Abweichung ist nur eine Warnung. */
  istOrga: boolean;
  /** Geladene Schützen (Einträge für unbekannte IDs fehlen). Mindestens die neu hinzugefügten. */
  schuetzen: PruefSchuetze[];
  /** Meldungen dieser Saison (werden nach saisonId und disziplinId gefiltert). */
  meldungen: PruefMeldung[];
  /** Andere Mannschaften derselben Saison. */
  andereMannschaften: PruefAndereMannschaft[];
  spoNummer?: string;
  /** Höchstzahl Schützen (Standard: MANNSCHAFT_MAX_SCHUETZEN). Beim Verschieben per Drag-and-drop darf eine Mannschaft kurz überfüllt sein. */
  maxSchuetzen?: number;
  /** Mannschaften, die bei "Schütze steht schon in anderer Mannschaft" nicht zählen (Quelle eines Verschiebens). */
  ignoriereMannschaften?: string[];
}

export interface PruefErgebnis {
  fehler: string[];
  warnungen: string[];
}

/** Schützen, die gegenüber der bisherigen Liste neu dazukommen (Mehrfachvorkommen zählen einzeln). */
export function neuHinzugefuegt(bisher: string[], neu: string[]): string[] {
  const rest = new Map<string, number>();
  for (const id of bisher) rest.set(id, (rest.get(id) || 0) + 1);
  const hinzu: string[] = [];
  for (const id of neu) {
    const n = rest.get(id) || 0;
    if (n > 0) rest.set(id, n - 1);
    else hinzu.push(id);
  }
  return hinzu;
}

export function pruefeNeueSchuetzen(e: PruefEingabe): PruefErgebnis {
  const fehler: string[] = [];
  const warnungen: string[] = [];
  const hinzu = neuHinzugefuegt(e.team.schuetzenIds, e.neueIds);
  // Nur Entfernen (oder unverändert): immer erlaubt.
  if (hinzu.length === 0) return { fehler, warnungen };

  const maxSchuetzen = e.maxSchuetzen ?? MANNSCHAFT_MAX_SCHUETZEN;
  if (e.neueIds.length > maxSchuetzen) {
    fehler.push(`Eine Mannschaft hat höchstens ${maxSchuetzen} Schützen.`);
  }
  if (new Set(e.neueIds).size !== e.neueIds.length) {
    fehler.push('Ein Schütze kann nur einmal in einer Mannschaft stehen.');
  }

  const schuetzeById = new Map(e.schuetzen.map(s => [s.id, s]));
  const meldungVon = new Map<string, PruefMeldung>();
  for (const m of e.meldungen) {
    if (m.disziplinId !== e.team.disziplinId) continue;
    if (m.saisonId && m.saisonId !== e.saisonId) continue;
    if (!meldungVon.has(m.schuetzeId)) meldungVon.set(m.schuetzeId, m);
  }
  const inAndererMannschaft = new Map<string, string>();
  for (const t of e.andereMannschaften) {
    if (t.disziplinId !== e.team.disziplinId || (e.team.id && t.id === e.team.id)) continue;
    if (e.ignoriereMannschaften?.includes(t.id)) continue;
    for (const id of t.schuetzenIds || []) if (!inAndererMannschaft.has(id)) inAndererMannschaft.set(id, t.name || t.id);
  }
  const klasseVon = (id: string): string => meldungVon.get(id)?.altersklasse || 'Unbekannt';

  for (const id of new Set(hinzu)) {
    const schuetze = schuetzeById.get(id);
    if (!schuetze) {
      fehler.push(`Schütze nicht gefunden (ID ${id}).`);
      continue;
    }
    const name = schuetzeName(schuetze, id);
    if (getShooterClubId(schuetze) !== e.team.vereinId) {
      fehler.push(`${name} gehört nicht zum Verein dieser Mannschaft.`);
    }
    if (!meldungVon.has(id)) {
      fehler.push(`${name} ist für diese Disziplin in dieser Saison nicht gemeldet.`);
      continue;
    }
    const andere = inAndererMannschaft.get(id);
    if (andere) {
      fehler.push(`${name} ist schon in der Mannschaft "${andere}" (gleiche Disziplin und Saison).`);
    }
    // Mannschaftsgruppe: gleiche Regeln wie beim automatischen Bilden
    const klasse = klasseVon(id);
    const anderePartner = e.neueIds.filter(x => x !== id).map(klasseVon);
    if (!passtZurMannschaft(e.spoNummer, anderePartner, klasse)) {
      const bekannte = anderePartner.filter(k => k !== 'Unbekannt');
      const teamGruppe = bekannte.length > 0 ? mannschaftsGruppe(e.spoNummer, bekannte[0]) : '';
      const text = `${name} (${klasse}) passt nach den Mannschaftsregeln nicht zu den anderen Schützen${teamGruppe ? ` (Gruppe ${teamGruppe})` : ''}.`;
      if (e.istOrga) warnungen.push(text);
      else fehler.push(text);
    }
  }
  return { fehler, warnungen };
}
