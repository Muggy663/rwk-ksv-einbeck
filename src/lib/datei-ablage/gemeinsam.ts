// src/lib/datei-ablage/gemeinsam.ts
// Kurzzeit-Ablage für Downloads aus der Android-App: Die App-WebView kann keine Dateien speichern.
// Die Datei wird kurz auf dem Server abgelegt und dann im Browser (Chrome) über einen Link geladen,
// der speichert sie wie jeden Download. Nur Server-Zugriff (Admin SDK); Firestore-Regeln sperren die Collection.
import { createHash, timingSafeEqual } from 'node:crypto';

export const ABLAGE_COLLECTION = 'datei_ablage';
/** Vercel nimmt höchstens 4,5 MB pro Anfrage an */
export const MAX_DATEI_BYTES = 4 * 1024 * 1024;
/** Ohne Anmeldung (öffentliche Tabellen-PDFs) kleiner, damit niemand die Ablage füllen kann */
export const MAX_ANONYM_BYTES = 2 * 1024 * 1024;
/** Firestore-Dokumente dürfen höchstens 1 MiB groß sein: Datei in Teile zerlegen */
export const TEIL_BYTES = 700 * 1024;
/** So lange bleibt der Link gültig */
export const GUELTIG_MS = 15 * 60 * 1000;

/** Nur Dateiarten, die die App selbst erzeugt. Kein HTML/SVG (sonst ließe sich darüber Code ausliefern). */
export const ERLAUBTE_TYPEN = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'text/calendar',
  'application/json',
  'text/plain',
  'image/png',
  'image/jpeg',
  'application/zip',
  'application/octet-stream',
]);

export function grundTyp(typ: string | null | undefined): string {
  return String(typ || '').split(';')[0].trim().toLowerCase();
}

/** Dateiname ohne Pfad- und Steuerzeichen, höchstens 120 Zeichen. */
export function sichererDateiname(name: string | null | undefined): string {
  const roh = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return (roh || 'datei').slice(0, 120);
}

export function schluesselHash(schluessel: string): string {
  return createHash('sha256').update(schluessel).digest('hex');
}

export function schluesselPasst(schluessel: string, gespeicherterHash: string): boolean {
  const a = Buffer.from(schluesselHash(schluessel), 'hex');
  const b = Buffer.from(String(gespeicherterHash || ''), 'hex');
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

/** Content-Disposition mit Umlauten (RFC 6266/5987). */
export function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * Abgelaufene Ablagen samt Teilen löschen. Läuft bei jedem Hochladen und täglich im Cron.
 * Gibt die Anzahl gelöschter Ablagen zurück.
 */
export async function raeumeDateiAblageAuf(
  db: FirebaseFirestore.Firestore,
  jetzt: number = Date.now(),
  hoechstens = 50
): Promise<number> {
  const alt = await db.collection(ABLAGE_COLLECTION).where('ablauf', '<', jetzt).limit(hoechstens).get();
  for (const d of alt.docs) {
    const teile = await d.ref.collection('teile').get();
    const batch = db.batch();
    teile.docs.forEach((t) => batch.delete(t.ref));
    batch.delete(d.ref);
    await batch.commit();
  }
  return alt.size;
}
