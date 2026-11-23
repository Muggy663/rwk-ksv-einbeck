/**
 * Ordnet KM-Disziplinen (nach SpO-Nummer) den KM-Saison-Typen zu.
 *
 * Hintergrund: Die Disziplinen in der Datenbank tragen KEIN Kategorie-Feld, nur
 * die SpO-Nummer ("1.10", "2.40", "12.10", ggf. mit Schüler-Suffix "S"). Die
 * Nummern sind nicht nach Waffenart getrennt: Block 1.x enthält Luftgewehr UND
 * Kleinkaliber-Gewehr, Block 2.x enthält Luftpistole UND Kleinkaliber-Pistole.
 * Ein reiner Präfix-Vergleich ("1." / "2.") mischt die Typen deshalb.
 *
 * Zuordnung (aus den tatsächlich vorhandenen Disziplinen):
 *   LD  (Luftdruck)          1.10 – 1.34   Luftgewehr, Auflage, Mix, 3-Stellung, Zimmerstutzen
 *                            2.10 – 2.19   Luftpistole (auch Auflage, Mix, Mehrkampf, Standard)
 *                            5.x           Armbrust
 *                            11.x          Lichtgewehr / Lichtpistole
 *                            12.x          Blasrohr
 *   KK  (Kleinkaliber)       1.35 – 1.99   KK-Gewehr (100 m, 50 m, 3x20, 3x40, Liegend ...)
 *                            3.x           (Altbestand, aktuell keine Disziplin)
 *   KKP (Kleinkaliber Pist.) 2.20 – 2.99   50 m Pistole, 25 m Pistole, Schnellfeuer, ZF, Standard
 *                            4.x           (Altbestand, aktuell keine Disziplin)
 *
 * Alle übrigen Nummern sind keiner dieser drei Saisons zugeordnet. Die Trennung folgt
 * den drei Schießständen: Luftdruck, Kleinkaliber-Gewehr und Kleinkaliber-Pistole.
 */

export type KMSaisonTyp = 'KK' | 'LD' | 'KKP';

/** Zerlegt "1.10", "2.40", "12.10", "1.10S" in Haupt- und Unternummer. */
export function parseSpoNummer(spoNummer: string | null | undefined): { major: number; minor: number } | null {
  if (!spoNummer) return null;
  const m = /^(\d+)\.(\d+)/.exec(String(spoNummer).trim());
  if (!m) return null;
  return { major: parseInt(m[1], 10), minor: parseInt(m[2], 10) };
}

/** Gehört die Disziplin (per SpO-Nummer) zum Saison-Typ? */
export function istDisziplinFuerTyp(spoNummer: string | null | undefined, typ: KMSaisonTyp): boolean {
  const n = parseSpoNummer(spoNummer);
  if (!n) return false;
  const { major, minor } = n;

  switch (typ) {
    case 'LD':
      return (major === 1 && minor <= 34) || (major === 2 && minor <= 19) || major === 5 || major === 11 || major === 12;
    case 'KK':
      return (major === 1 && minor >= 35) || major === 3;
    case 'KKP':
      return (major === 2 && minor >= 20) || major === 4;
    default:
      return false;
  }
}
