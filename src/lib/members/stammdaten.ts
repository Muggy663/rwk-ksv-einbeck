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

/**
 * Mitgliedsnummer zur Anzeige wie in Mitcom: gespeichert wird ohne führende 0 ("80170131"),
 * angezeigt mit führender 0 ("080170131"). Andere Formate bleiben unverändert.
 */
export function mitgliedsnummerAnzeige(nr: unknown): string {
  const s = String(nr ?? '').trim();
  return /^\d{8}$/.test(s) ? '0' + s : s;
}

/** Eingabe (mit oder ohne führende 0) in das gespeicherte Format bringen: höchstens eine führende 0 entfernen. */
export function mitgliedsnummerSpeichern(nr: unknown): string {
  const s = String(nr ?? '').trim();
  return /^0\d{8}$/.test(s) ? s.slice(1) : s;
}