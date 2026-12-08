"use client";
// iPhone: Das Dokument scrollt nicht mehr (App-Hülle), nur der Inhaltsbereich. Beim Antippen eines
// Eingabefeldes im unteren Teil kann die Tastatur es verdecken. Nach dem Einblenden der Tastatur
// wird das Feld deshalb in die Mitte des sichtbaren Bereichs geschoben.
import { useEffect } from 'react';

export function FokusSichtbarMachen() {
  useEffect(() => {
    const istTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    if (!istTouch) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const beiFokus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      // Nur Felder, bei denen eine Tastatur erscheint (keine Checkboxen, Radios, Datei-Felder, Buttons)
      if (!el || !el.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([type=range]):not([type=color]), textarea, [contenteditable="true"]')) return;
      if (timer) clearTimeout(timer);
      // Tastatur braucht einen Moment, bis sie eingeblendet ist
      timer = setTimeout(() => {
        try {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch {
          el.scrollIntoView();
        }
      }, 300);
    };
    document.addEventListener('focusin', beiFokus);
    return () => {
      document.removeEventListener('focusin', beiFokus);
      if (timer) clearTimeout(timer);
    };
  }, []);
  return null;
}
