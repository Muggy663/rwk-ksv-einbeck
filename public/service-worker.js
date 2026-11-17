/**
 * Selbstabschaltender Service Worker (Kill-Switch).
 *
 * Hintergrund: Der frühere Service Worker (Cache "rwk-app-v0.9.9.5") lieferte
 * Seiten per "Cache zuerst" aus und prüfte nie, ob es etwas Neueres gibt. Nach
 * einem Update bekamen Nutzer deshalb immer wieder die ALTE Seite, und der
 * "Aktualisieren"-Hinweis kam erneut – auch am Handy, weil der Zwischenspeicher
 * des Service Workers vom Neuladen nicht geleert wurde.
 *
 * Diese Datei ersetzt ihn: Beim Aktivieren werden alle Zwischenspeicher
 * gelöscht und der Service Worker meldet sich selbst ab. Es gibt bewusst KEINEN
 * fetch-Handler, Anfragen gehen also immer direkt ans Netz.
 *
 * Browser prüfen diese Datei bei Bestandsnutzern automatisch auf Änderungen
 * (Header: no-store), die Bereinigung läuft dadurch ohne Zutun der Nutzer.
 * IndexedDB (Firestore) und localStorage bleiben unangetastet.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      } catch (e) {
        // Bereinigung ist best effort
      }
      try {
        await self.registration.unregister();
      } catch (e) {
        // ignorieren
      }
    })()
  );
});
