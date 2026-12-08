// Hilfen für Schreibvorgänge in Blöcken (Firestore-Batch erlaubt max. 500 Operationen; wir nutzen höchstens 400).
export const MAX_BATCH_OPERATIONEN = 400;

export function inBloecke<T>(eintraege: T[], groesse: number = MAX_BATCH_OPERATIONEN): T[][] {
  if (groesse < 1) throw new Error('Blockgröße muss mindestens 1 sein');
  const ergebnis: T[][] = [];
  for (let i = 0; i < eintraege.length; i += groesse) ergebnis.push(eintraege.slice(i, i + groesse));
  return ergebnis;
}
