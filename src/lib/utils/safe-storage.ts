// localStorage-Zugriffe, die nie werfen. Safari wirft bei vollem oder gesperrtem Speicher
// (z. B. ältere Versionen im privaten Modus, Speicherquote). Ein Fehler darf weder die
// Darstellung noch die Anmeldung abbrechen: Dann wird nur nichts gemerkt.

function speicher(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function speicherLesen(schluessel: string): string | null {
  try {
    return speicher()?.getItem(schluessel) ?? null;
  } catch {
    return null;
  }
}

export function speicherSchreiben(schluessel: string, wert: string): boolean {
  try {
    const s = speicher();
    if (!s) return false;
    s.setItem(schluessel, wert);
    return true;
  } catch {
    return false;
  }
}

export function speicherEntfernen(schluessel: string): void {
  try {
    speicher()?.removeItem(schluessel);
  } catch {
    // ignorieren
  }
}
