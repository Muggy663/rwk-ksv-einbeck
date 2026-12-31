// src/lib/km/staende.ts
// Schießstände für Startlisten: Auswahl, Bereiche und "nächster Stand". Reine Funktionen, ohne Oberfläche.
// Die Stände sind eine frei gewählte Liste (z. B. 4 bis 9 oder 1 bis 11), sie müssen nicht bei 1 beginnen.

/** Stände, die zur Auswahl angeboten werden: 1 bis 15 und die Sonderstände 101/102 */
export const ALLE_STAENDE: number[] = [...Array.from({ length: 15 }, (_, i) => i + 1), 101, 102];

/** Sonderstände: dort darf ausschließlich Lichtgewehr/Lichtpistole geschossen werden */
export const SONDERSTAENDE: number[] = [101, 102];

/** Lichtgewehr, Lichtgewehr 3-stellung, Faszination Lichtgewehr, Lichtpistole, Faszination Lichtpistole (auch "Lichtpunkt"). */
export function istLichtDisziplin(name?: string | null): boolean {
  return /licht(gewehr|pistole|punkt)/i.test(String(name ?? ''));
}

/**
 * Darf in dieser Disziplin an diesem Stand geschossen werden? Die Sonderstände 101/102 sind nur für
 * Lichtgewehr und Lichtpistole, alle anderen Stände sind für jede Disziplin erlaubt.
 * Ist die Disziplin unbekannt, sind die Sonderstände gesperrt (sicherheitshalber).
 */
export function standErlaubtFuer(stand: number, disziplin?: string | null): boolean {
  if (!SONDERSTAENDE.includes(stand)) return true;
  return istLichtDisziplin(disziplin);
}

/** Normale Stände laufen bis 40, dazu kommen die Sonderstände 101 und 102 */
export const MAX_NORMALSTAND = 40;
/** Höchste Standnummer, die im Von/Bis-Feld eingegeben werden darf (102 = letzter Sonderstand) */
export const MAX_STAND_EINGABE = 102;
/** Alle Stände, die es gibt und die ein Bereich enthalten kann: 1 bis 40 sowie 101 und 102 */
const GUELTIGE_STAENDE: number[] = [...Array.from({ length: MAX_NORMALSTAND }, (_, i) => i + 1), 101, 102];

/** Angebotene Stände plus bereits gewählte (z. B. aus einer älteren Startliste mit Stand 16), sortiert, ohne Doppelte. */
export function auswahlListe(gewaehlt: number[]): number[] {
  return [...new Set([...ALLE_STAENDE, ...gewaehlt.filter((s) => Number.isFinite(s) && s > 0)])].sort((a, b) => a - b);
}

/**
 * Alle vorhandenen Stände von `von` bis `bis` (beide eingeschlossen). Vertauschte Grenzen werden getauscht.
 * Es zählen nur echte Stände: 1 bis 40 und die Sonderstände 101/102. 4 bis 9 ergibt 4 bis 9, 1 bis 102 ergibt
 * 1 bis 40 plus 101 und 102, 101 bis 102 nur die beiden Sonderstände (die Nummern 41 bis 100 gibt es nicht).
 */
export function standBereich(von: number, bis: number): number[] {
  const a = Math.max(1, Math.min(MAX_STAND_EINGABE, Math.trunc(Number(von) || 0)));
  const b = Math.max(1, Math.min(MAX_STAND_EINGABE, Math.trunc(Number(bis) || 0)));
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  return GUELTIGE_STAENDE.filter((s) => s >= lo && s <= hi);
}

/** Bereich plus (optional) die Sonderstände 101 und 102, z. B. 4 bis 9 und 101, 102 für Lichtpunkt und Luftpistole. */
export function standBereichMitSonder(von: number, bis: number, mitSonder: boolean): number[] {
  const liste = standBereich(von, bis);
  return mitSonder ? [...new Set([...liste, 101, 102])].sort((a, b) => a - b) : liste;
}

/** Der Stand nach `stand` in der gewählten Liste, oder undefined, wenn es keinen mehr gibt. */
export function naechsterStand(staende: number[], stand: number): number | undefined {
  return [...staende].sort((a, b) => a - b).find((s) => s > stand);
}

/** Kurztext für Anzeigen, z. B. "4-9" oder "1-5, 7, 101" */
export function standeKurztext(staende: number[]): string {
  const s = [...new Set(staende)].sort((a, b) => a - b);
  const teile: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    teile.push(j - i >= 2 ? `${s[i]}-${s[j]}` : s.slice(i, j + 1).join(', '));
    i = j + 1;
  }
  return teile.join(', ');
}

/** Belegter Stand eines anderen Starters; mit Disziplin wird beim Weiterschieben auf erlaubte Stände geachtet. */
export type BelegterStand = number | { stand: number; disziplin?: string | null };

/**
 * Setzt einen Starter auf `ziel` und schiebt belegte Folgestände weiter (nur in der Kette, die wirklich kollidiert).
 * `belegt` = Stände anderer Starter zur selben Startzeit (optional mit Disziplin: dann rückt jeder nur auf einen für
 * seine Disziplin erlaubten Stand). Rückgabe: neue Stände je bisherigem Stand (Map alt -> neu).
 */
export function schiebeKette(staende: number[], belegt: BelegterStand[], ziel: number): Map<number, number> {
  const verschoben = new Map<number, number>();
  const info = new Map<number, { bekannt: boolean; disziplin?: string | null }>();
  for (const b of belegt) {
    if (typeof b === 'number') info.set(b, { bekannt: false });
    else info.set(b.stand, { bekannt: true, disziplin: b.disziplin });
  }
  const sortiert = [...staende].sort((a, b) => a - b);
  let frei = ziel;
  while (info.has(frei)) {
    const wer = info.get(frei)!;
    const weiter = sortiert.find((s) => s > frei && (!wer.bekannt || standErlaubtFuer(s, wer.disziplin)));
    if (weiter === undefined) break; // kein weiterer erlaubter Stand: bleibt doppelt belegt (wird als Konflikt angezeigt)
    verschoben.set(frei, weiter);
    frei = weiter;
  }
  return verschoben;
}

/**
 * Verteilt Starter in Reihenfolge auf Durchgänge und Stände. Jeder bekommt den ersten freien Stand im frühesten
 * Durchgang, der für seine Disziplin erlaubt ist (101/102 nur Licht). Lichtstarter bekommen die Sonderstände zuerst,
 * damit die normalen Stände für die anderen frei bleiben. Ohne Sonderstände ist das die einfache Reihenfolge
 * Stand 1, 2, 3, … je Durchgang. Rückgabe je Starter: Durchgang (ab 1) und Stand, oder null, wenn es für seine
 * Disziplin gar keinen erlaubten Stand gibt.
 */
export function verteileAufStaende(
  starter: Array<{ disziplin?: string | null }>,
  staende: number[]
): Array<{ durchgang: number; stand: number } | null> {
  const belegt = new Map<number, Set<number>>();
  return starter.map((s) => {
    const erlaubt = staende.filter((st) => standErlaubtFuer(st, s.disziplin));
    if (erlaubt.length === 0) return null;
    const reihenfolge = istLichtDisziplin(s.disziplin)
      ? [...erlaubt.filter((st) => SONDERSTAENDE.includes(st)), ...erlaubt.filter((st) => !SONDERSTAENDE.includes(st))]
      : erlaubt;
    for (let dg = 1; ; dg++) {
      const set = belegt.get(dg) ?? new Set<number>();
      const stand = reihenfolge.find((st) => !set.has(st));
      if (stand !== undefined) {
        set.add(stand);
        belegt.set(dg, set);
        return { durchgang: dg, stand };
      }
    }
  });
}

/**
 * Prüft eine erzeugte Startliste: Steht jeder Starter auf einem gewählten Stand, und ist kein Stand zur selben
 * Startzeit doppelt belegt? Rückgabe: Beschreibung des ersten Fehlers oder null, wenn alles passt.
 */
export function pruefeStandBelegung(
  startliste: Array<{ stand?: string | number; startzeit?: string; disziplin?: string | null }>,
  staende: number[]
): string | null {
  const erlaubt = new Set(staende);
  const belegt = new Set<string>();
  for (const s of startliste) {
    const stand = parseInt(String(s.stand ?? ''), 10);
    if (!Number.isFinite(stand) || !erlaubt.has(stand)) return `Stand ${s.stand ?? '?'} gehört nicht zu den gewählten Ständen`;
    if (!standErlaubtFuer(stand, s.disziplin)) return `Stand ${stand} ist nur für Lichtgewehr und Lichtpistole (${s.disziplin || 'unbekannte Disziplin'})`;
    const key = `${s.startzeit || ''}|${stand}`;
    if (belegt.has(key)) return `Stand ${stand} ist um ${s.startzeit || '?'} doppelt belegt`;
    belegt.add(key);
  }
  return null;
}
