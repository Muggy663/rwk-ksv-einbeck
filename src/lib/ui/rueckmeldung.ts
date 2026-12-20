// src/lib/ui/rueckmeldung.ts
// Einheitliche Einblendungen (Toasts), damit Nutzer nach jeder Aktion sehen, was passiert ist.
// Verwendung:  toast(erfolg('Gespeichert', 'Die Änderung an Max Muster ist gespeichert.'));
//              toast(fehler('Nicht gespeichert', grundAus(error), 'Bitte versuche es gleich noch einmal.'));
// Erfolg: kurzer Titel mit Haken, in der Beschreibung steht konkret WAS (Name, Anzahl, Ziel).
// Fehler: sagt den Grund und was der Nutzer tun kann, bleibt etwas länger stehen.

export interface Rueckmeldung {
  title: string;
  description?: string;
  variant?: 'default' | 'destructive';
  duration?: number;
}

export function erfolg(titel: string, beschreibung?: string): Rueckmeldung {
  return { title: `✅ ${titel}`, description: beschreibung };
}

export function info(titel: string, beschreibung?: string): Rueckmeldung {
  return { title: titel, description: beschreibung };
}

export function fehler(titel: string, grund?: string, hinweis?: string): Rueckmeldung {
  const beschreibung = [grund, hinweis].filter((t): t is string => !!t && t.trim() !== '').join(' ');
  return { title: titel, description: beschreibung || undefined, variant: 'destructive', duration: 8000 };
}

/** Lesbarer Grund aus einem Fehler oder einer Server-Antwort ({ error: '...' }). */
export function grundAus(quelle: unknown, ersatz = 'Unbekannter Fehler.'): string {
  if (typeof quelle === 'string' && quelle.trim()) return quelle.trim();
  if (quelle && typeof quelle === 'object') {
    const q = quelle as { error?: unknown; message?: unknown };
    if (typeof q.error === 'string' && q.error.trim()) return q.error.trim();
    if (typeof q.message === 'string' && q.message.trim()) return q.message.trim();
  }
  return ersatz;
}

/** "1 Mitglied" / "3 Mitglieder": für Bestätigungen mit Anzahl. */
export function anzahlText(n: number, einzahl: string, mehrzahl: string): string {
  return `${n} ${n === 1 ? einzahl : mehrzahl}`;
}
