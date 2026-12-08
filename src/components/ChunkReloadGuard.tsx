"use client";
// Fängt "Loading chunk failed" ab, das nicht in einer Fehlerseite landet (z. B. bei Navigation
// oder nachgeladenen Komponenten nach einem Update), und lädt einmalig neu.
import { useEffect } from 'react';
import { istChunkFehler, neuLadenEinmalig } from '@/lib/utils/chunk-fehler';

export function ChunkReloadGuard() {
  useEffect(() => {
    const beiPromise = (e: PromiseRejectionEvent) => {
      if (istChunkFehler(e.reason)) neuLadenEinmalig();
    };
    const beiFehler = (e: ErrorEvent) => {
      if (istChunkFehler(e.error ?? e.message)) neuLadenEinmalig();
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
