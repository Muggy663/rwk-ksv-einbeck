// src/components/mobile/AndroidLayoutFix.tsx
"use client";

import { useEffect } from 'react';
import { useMobileDetection } from '@/hooks/use-mobile-detection';

export function AndroidLayoutFix() {
  const { isAndroid, isMobile } = useMobileDetection();

  useEffect(() => {
    if (!isAndroid || !isMobile) return;

    // Viewport-Höhe und Tastatur-Erkennung
    const handleResize = () => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
      const isKeyboardOpen = window.innerHeight < window.screen.height * 0.75;
      document.body.classList.toggle('keyboard-open', isKeyboardOpen);
    };
    const handleOrientation = () => {
      setTimeout(handleResize, 100);
    };

    // Touch-Feedback per Event-Delegation: EIN Listener statt je Button (früher hing ein
    // MutationObserver bei jeder DOM-Änderung Listener an alle Buttons und entfernte sie nie).
    let aktiv: Element | null = null;
    const handleTouchStart = (e: TouchEvent) => {
      const ziel = (e.target as Element | null)?.closest?.('button, [role="button"]') ?? null;
      if (!ziel) return;
      aktiv = ziel;
      ziel.classList.add('touch-active');
    };
    const handleTouchEnd = () => {
      const ziel = aktiv;
      aktiv = null;
      if (ziel) setTimeout(() => ziel.classList.remove('touch-active'), 150);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleOrientation);
    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientation);
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [isAndroid, isMobile]);

  if (!isAndroid || !isMobile) return null;

  return (
    <style jsx global>{`
      /* Android-spezifische CSS-Variablen */
      :root {
        --android-vh: calc(var(--vh, 1vh) * 100);
      }

      /* Touch-Feedback */
      .touch-active {
        opacity: 0.8 !important;
        transition: opacity 0.1s ease !important;
      }

      /* Keyboard-Anpassungen */
      .keyboard-open .mobile-content {
        height: calc(var(--android-vh) - var(--safe-header-height) - 60px) !important;
        overflow-y: auto !important;
      }
    `}</style>
  );
}
