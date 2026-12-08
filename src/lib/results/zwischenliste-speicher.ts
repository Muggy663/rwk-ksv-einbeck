// src/lib/results/zwischenliste-speicher.ts
// Sichert die noch nicht gespeicherten Ergebnisse (Zwischenliste) im Gerät.
// Grund: Auf dem iPhone geht die Seite beim Sperren, bei der automatischen Abmeldung
// oder beim App-Neustart verloren und mit ihr alle eingetippten Ergebnisse.
import type { PendingScoreEntry } from '@/types/rwk';

const PREFIX = 'rwk:zwischenliste:';
const MAX_ALTER_MS = 24 * 60 * 60 * 1000;

type Speicher = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function standardSpeicher(): Speicher | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function speichereZwischenliste(
  uid: string,
  eintraege: PendingScoreEntry[],
  speicher: Speicher | null = standardSpeicher(),
  jetzt: number = Date.now()
): void {
  if (!speicher || !uid) return;
  try {
    if (eintraege.length === 0) {
      speicher.removeItem(PREFIX + uid);
      return;
    }
    speicher.setItem(PREFIX + uid, JSON.stringify({ gespeichertAm: jetzt, eintraege }));
  } catch {
    // Speicher voll oder gesperrt (privater Modus): nur nicht sichern, die Eingabe läuft weiter
  }
}

export function ladeZwischenliste(
  uid: string,
  speicher: Speicher | null = standardSpeicher(),
  jetzt: number = Date.now()
): PendingScoreEntry[] {
  if (!speicher || !uid) return [];
  try {
    const roh = speicher.getItem(PREFIX + uid);
    if (!roh) return [];
    const daten = JSON.parse(roh) as { gespeichertAm?: number; eintraege?: PendingScoreEntry[] };
    if (!Array.isArray(daten.eintraege)) return [];
    if (typeof daten.gespeichertAm !== 'number' || jetzt - daten.gespeichertAm > MAX_ALTER_MS) return [];
    return daten.eintraege;
  } catch {
    return [];
  }
}

export function loescheZwischenliste(uid: string, speicher: Speicher | null = standardSpeicher()): void {
  if (!speicher || !uid) return;
  try {
    speicher.removeItem(PREFIX + uid);
  } catch {
    // ignorieren
  }
}
