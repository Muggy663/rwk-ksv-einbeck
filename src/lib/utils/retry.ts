// src/lib/utils/retry.ts
// Hilfen für unzuverlässige Verbindungen (z. B. Mobilfunk, iPhone):
// - Zeitlimit für Abfragen, die ohne Fehlermeldung hängen bleiben
// - automatische Wiederholung bei vorübergehenden Fehlern

/** Fehler, wenn eine Abfrage innerhalb des Zeitlimits keine Antwort liefert. */
export class ZeitlimitFehler extends Error {
  code = 'timeout';
  constructor(ms: number) {
    super(`Keine Antwort innerhalb von ${Math.round(ms / 1000)} Sekunden`);
    this.name = 'ZeitlimitFehler';
  }
}

// Diese Fehler ändern sich durch Wiederholen nicht (Rechte, falsche Abfrage, fehlender Index ...).
const NICHT_WIEDERHOLEN = new Set([
  'permission-denied',
  'unauthenticated',
  'invalid-argument',
  'failed-precondition',
  'not-found',
  'already-exists',
  'unimplemented',
]);

/** Lohnt sich ein neuer Versuch? Netzwerk-, Zeitlimit- und unbekannte Fehler: ja. */
export function istWiederholbar(fehler: unknown): boolean {
  const code = (fehler as { code?: unknown } | null)?.code;
  if (typeof code === 'string') {
    return !NICHT_WIEDERHOLEN.has(code.replace(/^firestore\//, ''));
  }
  return true;
}

/** Bricht mit ZeitlimitFehler ab, wenn die Promise nicht rechtzeitig fertig wird. */
export function mitZeitlimit<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ZeitlimitFehler(ms)), ms);
    promise.then(
      (wert) => { clearTimeout(timer); resolve(wert); },
      (fehler) => { clearTimeout(timer); reject(fehler); }
    );
  });
}

export interface WiederholungsOptionen {
  /** Anzahl Versuche insgesamt (Standard 3). */
  versuche?: number;
  /** Wartezeit vor Versuch 2, 3, ... in Millisekunden (Standard 1000, 2500). */
  wartezeitenMs?: number[];
  /** Zeitlimit je Versuch in Millisekunden (Standard 25000). */
  zeitlimitMs?: number;
  /** Wird vor jedem weiteren Versuch aufgerufen (für Statusanzeige). */
  onWiederholung?: (naechsterVersuch: number, versucheGesamt: number, fehler: unknown) => void;
}

/** Führt fn aus und wiederholt sie bei vorübergehenden Fehlern. Wirft nach dem letzten Versuch den letzten Fehler. */
export async function mitWiederholung<T>(
  fn: () => Promise<T>,
  optionen: WiederholungsOptionen = {}
): Promise<T> {
  const versuche = Math.max(1, optionen.versuche ?? 3);
  const wartezeiten = optionen.wartezeitenMs ?? [1000, 2500];
  const zeitlimit = optionen.zeitlimitMs ?? 25000;

  let letzterFehler: unknown;
  for (let versuch = 1; versuch <= versuche; versuch++) {
    try {
      return await mitZeitlimit(fn(), zeitlimit);
    } catch (fehler) {
      letzterFehler = fehler;
      if (versuch >= versuche || !istWiederholbar(fehler)) throw fehler;
      optionen.onWiederholung?.(versuch + 1, versuche, fehler);
      const warten = wartezeiten[Math.min(versuch - 1, wartezeiten.length - 1)] ?? 0;
      if (warten > 0) await new Promise((r) => setTimeout(r, warten));
    }
  }
  throw letzterFehler;
}
