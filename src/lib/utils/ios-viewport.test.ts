import { describe, it, expect } from 'vitest';
import { scrollVersatzFuerFeld, viewportHaengt } from './ios-viewport';

describe('scrollVersatzFuerFeld', () => {
  it('lässt sichtbare Felder in Ruhe', () => {
    expect(scrollVersatzFuerFeld(200, 44, 64, 400)).toBe(0);
  });
  it('schiebt ein Feld hinter der Tastatur nach oben in die Mitte', () => {
    // Sichtbar 64..400, Mitte 232; Feld bei 500..544 (Mitte 522) -> 290 nach oben scrollen
    expect(scrollVersatzFuerFeld(500, 44, 64, 400)).toBe(290);
  });
  it('schiebt ein Feld unter der Kopfleiste nach unten', () => {
    expect(scrollVersatzFuerFeld(20, 40, 64, 400)).toBeLessThan(0);
  });
});

describe('viewportHaengt', () => {
  it('erkennt eine dauerhaft geschrumpfte Höhe', () => {
    expect(viewportHaengt(932, 873)).toBe(true);
    expect(viewportHaengt(932, 930)).toBe(false);
  });
});
