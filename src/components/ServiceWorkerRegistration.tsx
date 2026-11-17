"use client";

import { useEffect } from 'react';

/**
 * Entfernt den früheren Service Worker (/service-worker.js) samt Zwischenspeicher.
 *
 * Der alte Service Worker lieferte Seiten "Cache zuerst" aus und führte dadurch
 * nach Updates immer wieder zur alten Version (und zum erneuten
 * "Aktualisieren"-Hinweis). Er wird nicht mehr registriert. Diese Komponente
 * räumt bei Bestandsnutzern auf; zusätzlich ersetzt public/service-worker.js den
 * alten Worker durch eine selbstabschaltende Version.
 *
 * Es wird nur Cache Storage und die Registrierung von /service-worker.js
 * berührt – nicht IndexedDB (Firestore) und nicht localStorage.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then(registrations => {
          registrations.forEach(registration => {
            const scriptUrl =
              registration.active?.scriptURL ||
              registration.waiting?.scriptURL ||
              registration.installing?.scriptURL ||
              '';
            if (scriptUrl.endsWith('/service-worker.js')) {
              registration.unregister().catch(() => {});
            }
          });
        })
        .catch(() => {});
    }

    if ('caches' in window) {
      caches
        .keys()
        .then(names => Promise.all(names.filter(name => name.startsWith('rwk-app-')).map(name => caches.delete(name))))
        .catch(() => {});
    }
  }, []);

  return null;
}
