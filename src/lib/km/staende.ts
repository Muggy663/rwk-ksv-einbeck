// src/lib/km/staende.ts
// Schießstände für Startlisten: Auswahl, Bereiche und "nächster Stand". Reine Funktionen, ohne Oberfläche.
// Die Stände sind eine frei gewählte Liste (z. B. 4 bis 9 oder 1 bis 11), sie müssen nicht bei 1 beginnen.

/** Stände, die zur Auswahl angeboten werden: 1 bis 15 und die Sonderstände 101/102 */
export const ALLE_STAENDE: number[] = [...Array.from({ length: 15 }, (_, i) => i + 1), 101, 102];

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

/**
 * Setzt `stand` für `aktuell` und schiebt belegte Folgestände weiter (nur in der Kette, die wirklich kollidiert).
 * `belegt` = Stände anderer Starter zur selben Startzeit. Rückgabe: neue Stände je bisherigem Stand (Map alt -> neu).
 */
export function schiebeKette(staende: number[], belegt: number[], ziel: number): Map<number, number> {
  const verschoben = new Map<number, number>();
  const besetzt = new Set(belegt);
  let frei = ziel;
  while (besetzt.has(frei)) {
    const weiter = naechsterStand(staende, frei);
    if (weiter === undefined) break; // kein weiterer Stand: letzter bleibt doppelt belegt (wird als Konflikt angezeigt)
    verschoben.set(frei, weiter);
    frei = weiter;
  }
  return verschoben;
}

/**
 * Prüft eine erzeugte Startliste: Steht jeder Starter auf einem gewählten Stand, und ist kein Stand zur selben
 * Startzeit doppelt belegt? Rückgabe: Beschreibung des ersten Fehlers oder null, wenn alles passt.
 */
export function pruefeStandBelegung(
  startliste: Array<{ stand?: string | number; startzeit?: string }>,
  staende: number[]
): string | null {
  const erlaubt = new Set(staende);
  const belegt = new Set<string>();
  for (const s of startliste) {
    const stand = parseInt(String(s.stand ?? ''), 10);
    if (!Number.isFinite(stand) || !erlaubt.has(stand)) return `Stand ${s.stand ?? '?'} gehört nicht zu den gewählten Ständen`;
    const key = `${s.startzeit || ''}|${stand}`;
    if (belegt.has(key)) return `Stand ${stand} ist um ${s.startzeit || '?'} doppelt belegt`;
    belegt.add(key);
  }
  return null;
}
