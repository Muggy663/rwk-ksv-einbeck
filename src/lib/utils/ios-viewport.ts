// src/lib/utils/ios-viewport.ts
// Reine Rechenhilfen für den iPhone-Viewport-Baustein (testbar ohne Browser).

/**
 * Um wie viele Pixel muss der Inhaltsbereich scrollen, damit das Feld in der Mitte des
 * sichtbaren Bereichs (oberhalb der Tastatur) liegt? 0 = Feld ist schon gut sichtbar.
 *
 * @param feldOben     Oberkante des Feldes relativ zum Fenster (getBoundingClientRect().top)
 * @param feldHoehe    Höhe des Feldes
 * @param sichtbarOben Oberkante des sichtbaren Bereichs (z. B. Unterkante der Kopfleiste)
 * @param sichtbarUnten Unterkante des sichtbaren Bereichs (visualViewport.height, also über der Tastatur)
 */
export function scrollVersatzFuerFeld(feldOben: number, feldHoehe: number, sichtbarOben: number, sichtbarUnten: number): number {
  const rand = 12;
  const feldUnten = feldOben + feldHoehe;
  if (feldOben >= sichtbarOben + rand && feldUnten <= sichtbarUnten - rand) return 0;
  const mitte = sichtbarOben + (sichtbarUnten - sichtbarOben) / 2;
  return Math.round(feldOben + feldHoehe / 2 - mitte);
}

/** Ist die Fensterhöhe nach dem Schließen der Tastatur dauerhaft zu klein geblieben? */
export function viewportHaengt(maxHoehe: number, aktuelleHoehe: number): boolean {
  return maxHoehe - aktuelleHoehe > 4;
}
