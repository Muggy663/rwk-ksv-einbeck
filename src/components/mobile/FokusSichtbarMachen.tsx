"use client";
// iPhone-Viewport-Baustein (App-Hülle: das Dokument scrollt nicht, nur #app-scroll).
//
// Bekannte iOS-Eigenheiten, die hier abgefangen werden:
// 1. Öffnet sich die Tastatur, verschiebt iOS das DOKUMENT (auch bei overflow:hidden) und setzt es
//    nicht immer zurück. Die Kopfleiste verschwindet dann, bis das Gerät gedreht wird.
//    -> Dokument nach Fokuswechsel und bei Verschiebung des sichtbaren Bereichs auf 0 zurücksetzen.
// 2. scrollIntoView würde ebenfalls das Dokument verschieben -> stattdessen nur den Inhaltsbereich scrollen.
// 3. Homescreen-App: 100dvh ist beim Kaltstart oft zu klein (Streifen unten) -> dort 100vh verwenden.
// 4. Homescreen-App: Nach dem ersten Schließen der Tastatur bleibt die Höhe manchmal zu klein
//    -> App-Hülle kurz neu vermessen lassen.
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { scrollVersatzFuerFeld, viewportHaengt } from '@/lib/utils/ios-viewport';

const TEXTFELD = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([type=range]):not([type=color]), textarea, [contenteditable="true"]';

export function FokusSichtbarMachen() {
  const pfad = usePathname();

  // Seitenwechsel: Das Dokument selbst scrollt nicht (nur #app-scroll), daher übernimmt Next das nicht.
  // Neue Seite: nach oben. Zurück/Vor (Browser-Pfeil, Wischgeste): letzte Position der Seite wiederherstellen.
  const positionen = useRef(new Map<string, number>());
  const aktuellerPfad = useRef<string | null>(null);
  const zurueckZu = useRef<string | null>(null);
  useEffect(() => {
    // Merkt den Pfad, auf den Zurück/Vor führt (Hash- oder Dialog-Historie ändert den Pfad nicht)
    const beiHistorie = () => { zurueckZu.current = window.location.pathname; };
    const bereich = document.getElementById('app-scroll');
    const beiScroll = () => {
      // Während des Wechsels gehört die Position noch zur alten Seite: nicht unter dem neuen Pfad merken
      if (!bereich || aktuellerPfad.current !== window.location.pathname) return;
      positionen.current.set(aktuellerPfad.current, bereich.scrollTop);
    };
    window.addEventListener('popstate', beiHistorie);
    bereich?.addEventListener('scroll', beiScroll, { passive: true });
    return () => {
      window.removeEventListener('popstate', beiHistorie);
      bereich?.removeEventListener('scroll', beiScroll);
    };
  }, []);
  useEffect(() => {
    aktuellerPfad.current = pfad;
    const istZurueck = zurueckZu.current === pfad;
    zurueckZu.current = null;
    if (window.location.hash) return;
    const bereich = document.getElementById('app-scroll');
    if (!bereich) return;
    const ziel = istZurueck ? (positionen.current.get(pfad) ?? 0) : 0;
    if (ziel === 0) { bereich.scrollTop = 0; return; }
    // Inhalte laden oft nach: wiederholt versuchen, bis die Seite hoch genug ist (max. 1,5 s)
    const start = performance.now();
    let frame = 0;
    let abgebrochen = false;
    const abbrechen = () => { abgebrochen = true; };
    const ereignisse = ['touchstart', 'wheel', 'pointerdown', 'keydown'] as const;
    ereignisse.forEach(e => bereich.addEventListener(e, abbrechen, { passive: true, once: true }));
    const versuch = () => {
      if (abgebrochen) return; // Nutzer scrollt selbst: nicht dagegen arbeiten
      bereich.scrollTop = ziel;
      if (Math.abs(bereich.scrollTop - ziel) > 2 && performance.now() - start < 1500) frame = requestAnimationFrame(versuch);
    };
    versuch();
    return () => {
      cancelAnimationFrame(frame);
      ereignisse.forEach(e => bereich.removeEventListener(e, abbrechen));
    };
  }, [pfad]);

  useEffect(() => {
    const istTouch = window.matchMedia?.('(pointer: coarse)').matches;
    if (!istTouch) return;
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
      || window.matchMedia?.('(display-mode: standalone)').matches;

    // (3) Höhe der App-Hülle
    document.documentElement.style.setProperty('--app-hoehe', standalone ? '100vh' : '100dvh');

    const timer: ReturnType<typeof setTimeout>[] = [];
    const spaeter = (fn: () => void, ms: number) => { timer.push(setTimeout(fn, ms)); };

    // (1) Dokument zurücksetzen (nur das Dokument, der Inhaltsbereich behält seine Position)
    const dokumentZurueck = () => {
      // Feld in einem Dialog/Menü (außerhalb des Inhaltsbereichs): iOS darf das Dokument verschieben,
      // sonst landet das Feld hinter der Tastatur. Zurückgesetzt wird beim Verlassen des Feldes.
      const aktiv = document.activeElement as HTMLElement | null;
      if (aktiv?.matches?.(TEXTFELD) && !document.getElementById('app-scroll')?.contains(aktiv)) return;
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
      if (document.documentElement.scrollTop !== 0) document.documentElement.scrollTop = 0;
      if (document.body.scrollTop !== 0) document.body.scrollTop = 0;
    };
    const gestaffeltZurueck = () => { [0, 50, 150, 300, 600].forEach(ms => spaeter(dokumentZurueck, ms)); };

    // (2) Feld über der Tastatur in den sichtbaren Teil des Inhaltsbereichs schieben
    const feldZeigen = (el: HTMLElement) => {
      const bereich = document.getElementById('app-scroll');
      if (!bereich || !bereich.contains(el)) return; // Dialoge/Menüs liegen außerhalb und regeln das selbst
      const r = el.getBoundingClientRect();
      const kopf = document.getElementById('app-header')?.getBoundingClientRect().bottom ?? 0;
      const unten = window.visualViewport?.height ?? window.innerHeight;
      const versatz = scrollVersatzFuerFeld(r.top, r.height, Math.max(0, kopf), unten);
      if (versatz !== 0) bereich.scrollBy({ top: versatz, behavior: 'smooth' });
    };

    let maxHoehe = window.innerHeight;
    const beiGroesse = () => { maxHoehe = Math.max(maxHoehe, window.innerHeight); };
    let geheilt = false; // je Tastatur-Schließen höchstens einmal
    const beiDrehung = () => {
      maxHoehe = 0; // Hoch-/Querformat haben andere Höhen
      spaeter(() => { maxHoehe = window.innerHeight; }, 400);
      gestaffeltZurueck();
    };

    // (4) Hülle neu vermessen, wenn die Höhe nach dem Schließen der Tastatur hängen bleibt
    const huelleHeilen = () => {
      if (!standalone || geheilt || maxHoehe === 0) return;
      if ((document.activeElement as HTMLElement | null)?.matches?.(TEXTFELD)) return; // Fokus nur gewechselt, Tastatur noch offen
      if (!viewportHaengt(maxHoehe, window.innerHeight)) return;
      geheilt = true;
      const huelle = document.querySelector<HTMLElement>('.app-shell');
      const bereich = document.getElementById('app-scroll');
      if (!huelle) return;
      const pos = bereich?.scrollTop ?? 0;
      huelle.style.display = 'none';
      void huelle.offsetHeight; // erzwingt die Neuberechnung ohne Zwischenbild
      huelle.style.display = '';
      if (bereich) bereich.scrollTop = pos;
    };

    const beiFokus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.matches?.(TEXTFELD)) return;
      geheilt = false;
      gestaffeltZurueck();
      spaeter(() => feldZeigen(el), 320); // nach dem Einblenden der Tastatur
    };
    const beiFokusVerlust = () => {
      gestaffeltZurueck();
      spaeter(huelleHeilen, 160);
    };

    const vv = window.visualViewport;
    document.addEventListener('focusin', beiFokus);
    document.addEventListener('focusout', beiFokusVerlust);
    window.addEventListener('resize', beiGroesse);
    window.addEventListener('scroll', dokumentZurueck, { passive: true });
    window.addEventListener('orientationchange', beiDrehung);
    vv?.addEventListener('scroll', dokumentZurueck);
    vv?.addEventListener('resize', gestaffeltZurueck);
    dokumentZurueck();

    return () => {
      document.removeEventListener('focusin', beiFokus);
      document.removeEventListener('focusout', beiFokusVerlust);
      window.removeEventListener('resize', beiGroesse);
      window.removeEventListener('scroll', dokumentZurueck);
      window.removeEventListener('orientationchange', beiDrehung);
      vv?.removeEventListener('scroll', dokumentZurueck);
      vv?.removeEventListener('resize', gestaffeltZurueck);
      timer.forEach(clearTimeout);
    };
  }, []);
  return null;
}
