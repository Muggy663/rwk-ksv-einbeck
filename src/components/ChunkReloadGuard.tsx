"use client";
// Fängt "Loading chunk failed" ab, das nicht in einer Fehlerseite landet (z. B. bei Navigation
// oder nachgeladenen Komponenten nach einem Update), und lädt einmalig neu.
import { useEffect } from 'react';
import { istChunkFehler, neuLadenWennErreichbar } from '@/lib/utils/chunk-fehler';

// Ersatz für AbortSignal.timeout auf älteren iPhones (iOS 15 und älter kennen es nicht).
// Ohne diesen Ersatz scheitern dort alle Anfragen mit Zeitlimit sofort.
if (typeof AbortSignal !== 'undefined' && typeof (AbortSignal as any).timeout !== 'function') {
  (AbortSignal as any).timeout = (ms: number) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('Zeitlimit überschritten', 'TimeoutError')), ms);
    return controller.signal;
  };
}

export function ChunkReloadGuard() {
  useEffect(() => {
    const beiPromise = (e: PromiseRejectionEvent) => {
      if (istChunkFehler(e.reason)) void neuLadenWennErreichbar();
    };
    const beiFehler = (e: ErrorEvent) => {
      if (istChunkFehler(e.error ?? e.message)) void neuLadenWennErreichbar();
    };
    window.addEventListener('unhandledrejection', beiPromise);
    window.addEventListener('error', beiFehler);
    return () => {
      window.removeEventListener('unhandledrejection', beiPromise);
      window.removeEventListener('error', beiFehler);
    };
  }, []);
  return null;
}
