// src/lib/utils/schuetzen-suche.ts
// Reine Hilfen für die Schützensuche und saisonübergreifende Statistik (ohne Firebase, testbar).

/**
 * Präfix-Varianten für eine Firestore-Namensabfrage (orderBy + startAt/endAt ist groß-/kleinschreibungsabhängig).
 * Liefert den Begriff wie eingegeben und mit großen Anfangsbuchstaben je Wort, ohne Doppelte.
 */
export function praefixVarianten(begriff: string): string[] {
  const roh = begriff.trim().replace(/\s+/g, ' ');
  if (!roh) return [];
  const kapitalisiert = roh
    .split(' ')
    .map(w => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
  return Array.from(new Set([roh, kapitalisiert]));
}

/** Passt ein Name zu allen eingegebenen Begriffen (Teilstring, Groß-/Kleinschreibung egal, Reihenfolge egal)? */
export function passtZuBegriffen(text: string, suchbegriff: string): boolean {
  const begriffe = suchbegriff.toLowerCase().split(/\s+/).filter(Boolean);
  const t = text.toLowerCase();
  return begriffe.length > 0 && begriffe.every(b => t.includes(b));
}

/** Entfernt nur Einträge mit identischem Schlüssel (z. B. Collection + Dokument-ID); die erste Fundstelle bleibt. */
export function eindeutigNachSchluessel<T>(items: T[], schluessel: (item: T) => string): T[] {
  const gesehen = new Set<string>();
  return items.filter(item => {
    const k = schluessel(item);
    if (gesehen.has(k)) return false;
    gesehen.add(k);
    return true;
  });
}

/** Führt Aufgaben mit höchstens `max` gleichzeitig aus; liefert je Aufgabe Erfolg oder Fehler (Reihenfolge bleibt). */
export async function mitBegrenzterParallelitaet<T>(
  aufgaben: Array<() => Promise<T>>,
  max = 4
): Promise<PromiseSettledResult<T>[]> {
  const ergebnisse: PromiseSettledResult<T>[] = new Array(aufgaben.length);
  let naechste = 0;
  const arbeiter = Array.from({ length: Math.max(1, Math.min(max, aufgaben.length)) }, async () => {
    while (naechste < aufgaben.length) {
      const i = naechste++;
      try {
        ergebnisse[i] = { status: 'fulfilled', value: await aufgaben[i]() };
      } catch (reason) {
        ergebnisse[i] = { status: 'rejected', reason };
      }
    }
  });
  await Promise.all(arbeiter);
  return ergebnisse;
}
