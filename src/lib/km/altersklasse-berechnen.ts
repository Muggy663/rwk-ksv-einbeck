// src/lib/km/altersklasse-berechnen.ts
// Reine Berechnung (ohne Datenbank) rund um die gespeicherte Altersklasse einer Meldung.
// Wird von der Meldungs-API und von altersklasse-aktualisieren.ts benutzt und ist einzeln testbar.
import { ermittleEinzelklasse, type KmAltersklasse } from '@/lib/utils/altersklassen';
import { passtZurMannschaft } from './mannschaft-bearbeiten';

export interface KlasseSchuetze {
  birthYear?: number;
  gender?: string;
  sondergenehmigung?: boolean;
}

export interface KlasseDisziplin {
  auflage?: boolean;
  spoNummer?: string;
}

/**
 * Altersklasse einer Meldung, berechnet wie beim Anlegen der Meldung
 * (Disziplin auflage/spoNummer, Saisonjahr, Altersklassen-Liste, Altersgenehmigung des Schützen).
 * Null, wenn sich keine Klasse bestimmen lässt.
 */
export function berechneMeldungsKlasse(p: {
  schuetze: KlasseSchuetze | null | undefined;
  disziplin: KlasseDisziplin | null | undefined;
  saisonJahr: number | null | undefined;
  altersklassen: KmAltersklasse[];
}): string | null {
  if (!p.schuetze || !p.disziplin) return null;
  const jahr = Number(p.saisonJahr);
  if (!Number.isInteger(jahr)) return null;
  return (
    ermittleEinzelklasse({
      birthYear: p.schuetze.birthYear,
      gender: p.schuetze.gender,
      auflage: !!p.disziplin.auflage,
      spoNummer: p.disziplin.spoNummer,
      saisonJahr: jahr,
      altersklassen: p.altersklassen,
      altersgenehmigung: !!p.schuetze.sondergenehmigung,
    }) || null
  );
}

/** Klasse, die gespeichert werden soll: die neu berechnete, sonst die bisherige behalten. */
export function klasseZumSpeichern(berechnet: string | null, gespeichert: unknown): string | null {
  if (berechnet) return berechnet;
  return typeof gespeichert === 'string' && gespeichert ? gespeichert : null;
}

export interface MeldungKlasse {
  id: string;
  altersklasse?: string | null;
}

/** Welche Meldungen bekommen eine andere Klasse? (Nur wenn eine neue Klasse berechnet wurde.) */
export function klassenAenderungen(
  meldungen: MeldungKlasse[],
  neueKlasseJeMeldung: Record<string, string | null>
): Array<{ id: string; alt: string | null; neu: string }> {
  const ergebnis: Array<{ id: string; alt: string | null; neu: string }> = [];
  for (const m of meldungen) {
    const neu = neueKlasseJeMeldung[m.id];
    if (!neu) continue;
    const alt = m.altersklasse || null;
    if (alt !== neu) ergebnis.push({ id: m.id, alt, neu });
  }
  return ergebnis;
}

/**
 * Passt die Klasse des Schützen noch zur Gruppe der anderen Mitglieder der Mannschaft?
 * Ohne andere Mitglieder oder bei unbekannter Klasse gilt: passt (fehlende Daten blockieren nicht).
 */
export function passtKlasseZuMitgliedern(spoNummer: string | undefined, andereKlassen: string[], neueKlasse: string): boolean {
  return passtZurMannschaft(spoNummer, andereKlassen, neueKlasse);
}
