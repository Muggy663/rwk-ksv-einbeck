// Kleine, reine Hilfen für Mitglieder-Stammdaten (Server und Oberfläche).

/** Höchstes erlaubtes Geburtsjahr: das aktuelle Jahr. */
export function maxGeburtsjahr(jetzt: Date = new Date()): number {
  return jetzt.getFullYear();
}

export const MIN_GEBURTSJAHR = 1900;

/** Ist das Geburtsjahr eine ganze Zahl zwischen 1900 und dem aktuellen Jahr? */
export function istGueltigesGeburtsjahr(jahr: unknown, jetzt: Date = new Date()): jahr is number {
  return (
    typeof jahr === 'number' &&
    Number.isInteger(jahr) &&
    jahr >= MIN_GEBURTSJAHR &&
    jahr <= maxGeburtsjahr(jetzt)
  );
}

/** Text für Fehlermeldungen. */
export function geburtsjahrHinweis(jetzt: Date = new Date()): string {
  return `Das Geburtsjahr muss zwischen ${MIN_GEBURTSJAHR} und ${maxGeburtsjahr(jetzt)} liegen.`;
}

/** Namen bereinigen: Leerzeichen am Rand entfernen, mehrfache Leerzeichen zu einem. */
export function normalisiereName(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
}
