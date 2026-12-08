"use client";
import { speicherLesen, speicherSchreiben } from '@/lib/utils/safe-storage';
import { useEffect } from 'react';
import { logDebug } from '@/lib/utils/secure-logger';

export function ForceRefresh() {
  useEffect(() => {
    // Version automatisch aus Build-Zeit generieren
    const currentVersion = process.env.NEXT_PUBLIC_BUILD_ID || '1.8.1';
    const storedVersion = speicherLesen('app_version');
    
    if (storedVersion !== currentVersion) {
      logDebug(`Version Update: ${storedVersion} → ${currentVersion}`);
      
      // Cache leeren
      if ('caches' in window) {
        caches.keys().then(names => {
          names.forEach(name => caches.delete(name));
        });
      }
      
      // Service Worker aktualisieren
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then(registrations => {
          registrations.forEach(registration => registration.unregister());
        });
      }
      
      // Neue Version speichern. Ist der Speicher nicht beschreibbar, NICHT neu laden (sonst Endlosschleife)
      if (!speicherSchreiben('app_version', currentVersion)) return;
      
      // Hard Reload mit Cache-Bypass
      setTimeout(() => {
        window.location.reload();
      }, 500);
    }
  }, []);

  return null;
}
