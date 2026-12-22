// src/lib/km/mannschaftsregeln.ts
// Ermittelt anhand der Mannschaftsregeln (mannschaftsregeln-daten.ts, Seite /km-orga/mannschaftsregeln),
// in welcher Mannschaftsgruppe eine Einzel-Altersklasse bei einer Disziplin startet.
import { mannschaftsregeln as standardRegeln, type MannschaftsRegelDisziplin } from './mannschaftsregeln-daten';

export type RegelErgebnis =
  | { art: 'gruppe'; name: string }
  /** Für die Disziplin steht in den Regeln "keine Mannschaftswertung". */
  | { art: 'keineMannschaft' }
  /** Für die Disziplin gibt es Regeln, aber diese Klasse ist dort nicht für Mannschaften vorgesehen. */
  | { art: 'nichtErlaubt' }
  /** Für die Disziplin sind keine Regeln hinterlegt. */
  | { art: 'keineRegel' };

/**
 * Vereinheitlicht Kurzschreibweisen der Regeln auf die Klassennamen aus km_altersklassen,
 * z. B. "Jugend m" -> "Jugend männl.", "Juniorinnen I" -> "Junioren I weibl.".
 */
export function normalisiereKlassenname(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ');
  let m = n.match(/^(Sch(?:ü|ue)ler|Jugend|Junioren (?:I|II)) ([mw])$/);
  if (m) return `${m[1]} ${m[2] === 'm' ? 'männl.' : 'weibl.'}`;
  m = n.match(/^Juniorinnen (I|II)$/);
  if (m) return `Junioren ${m[1]} weibl.`;
  return n;
}

/**
 * Früher hieß die Gruppe "Senioren III-V gemischt" (Senioren VI fehlte). Bestehende Mannschaften tragen
 * noch den alten Namen: Für Vergleiche wird er auf den heutigen Namen abgebildet.
 */
const FRUEHERE_GRUPPENNAMEN: Record<string, string> = {
  'Senioren III-V gemischt': 'Senioren III-VI gemischt',
};
export function kanonischerGruppenname(name: string): string {
  return FRUEHERE_GRUPPENNAMEN[name] ?? name;
}

export function ermittleRegelGruppe(
  spoNummer: string,
  einzelklasse: string,
  regeln: Record<string, MannschaftsRegelDisziplin> = standardRegeln
): RegelErgebnis {
  const eintraege = Object.values(regeln).filter((d) => d.spoNummer === spoNummer);
  if (eintraege.length === 0) return { art: 'keineRegel' };

  const klasse = normalisiereKlassenname(einzelklasse);
  const gruppen = eintraege.flatMap((d) => d.mannschaften);
  for (const g of gruppen) {
    if (g.erlaubteKlassen.some((k) => normalisiereKlassenname(k) === klasse)) {
      return { art: 'gruppe', name: g.name };
    }
  }
  const hatMoeglicheGruppe = gruppen.some((g) => g.erlaubteKlassen.length > 0);
  return hatMoeglicheGruppe ? { art: 'nichtErlaubt' } : { art: 'keineMannschaft' };
}
