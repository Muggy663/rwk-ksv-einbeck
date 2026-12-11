// src/lib/utils/chunk-fehler.ts
// Nach einem Deploy fordert eine noch offene alte Seite Programmteile an, die es nicht mehr gibt
// ("Loading chunk ... failed"). Dann hilft nur ein Neuladen. Damit keine Schleife entsteht,
// wird höchstens einmal pro Minute automatisch neu geladen.

const SCHLUESSEL = 'rwk:chunk-reload';
const SPERRE_MS = 60 * 1000;

export function istChunkFehler(fehler: unknown): boolean {
  const name = (fehler as { name?: unknown } | null)?.name;
  const text = String((fehler as { message?: unknown } | null)?.message ?? fehler ?? '');
  return name === 'ChunkLoadError' || /Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(text);
}

/** Lädt die Seite neu, außer es wurde in der letzten Minute schon automatisch neu geladen. Gibt zurück, ob neu geladen wird. */
export function neuLadenEinmalig(jetzt: number = Date.now(), speicher: Pick<Storage, 'getItem' | 'setItem'> | null = sicherSessionStorage()): boolean {
  if (typeof window === 'undefined') return false;
  // Ohne Speicher keine Schleifen-Sperre möglich: dann lieber nicht automatisch neu laden
  if (!speicher) return false;
  // Offline würde Neuladen nichts bringen, sondern nur die Seite (und Eingaben) wegwerfen
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const zuletzt = Number(speicher.getItem(SCHLUESSEL) || 0);
    if (zuletzt && jetzt - zuletzt < SPERRE_MS) return false;
    speicher.setItem(SCHLUESSEL, String(jetzt));
  } catch {
    // Speicher gesperrt: lieber nicht automatisch neu laden (Schleifengefahr)
    return false;
  }
  window.location.reload();
  return true;
}

function sicherSessionStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Wie neuLadenEinmalig, aber nur, wenn der Server gerade erreichbar ist. Bei schwachem Netz
 * (Schießstand im Keller) scheitert sonst das Neuladen selbst und Safari zeigt
 * "Seite kann nicht geöffnet werden" statt der noch funktionierenden Seite.
 */
let laufendePruefung: Promise<boolean> | null = null;
export function neuLadenWennErreichbar(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  // Mehrere Chunk-Fehler auf einmal: nur eine Prüfung
  if (laufendePruefung) return laufendePruefung;
  laufendePruefung = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const antwort = await fetch('/api/version', { cache: 'no-store', signal: controller.signal });
      if (!antwort.ok) throw new Error(String(antwort.status));
    } catch {
      window.dispatchEvent(new CustomEvent('rwk:verbindungsproblem'));
      return false;
    } finally {
      clearTimeout(timer);
      setTimeout(() => { laufendePruefung = null; }, 10_000);
    }
    return neuLadenEinmalig();
  })();
  return laufendePruefung;
}
