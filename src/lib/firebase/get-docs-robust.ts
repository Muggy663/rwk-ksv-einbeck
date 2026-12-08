// src/lib/firebase/get-docs-robust.ts
// Firestore-Abfrage für unzuverlässige Verbindungen (Mobilfunk, iPhone).
//
// Normales getDocs liefert bei fehlender Verbindung KEINEN Fehler, sondern ein leeres Ergebnis aus
// dem Zwischenspeicher. Die Seite hält das dann für "es gibt keine Daten". getDocsFromServer wirft
// stattdessen einen Fehler; mitWiederholung versucht es mehrmals mit Zeitlimit und wachsenden Pausen.
import { getDocsFromServer, type DocumentData, type Query, type QuerySnapshot } from 'firebase/firestore';
import { mitWiederholung, type WiederholungsOptionen } from '@/lib/utils/retry';
import { meldeVerbindungsproblem } from '@/lib/utils/verbindung';

const STANDARD: WiederholungsOptionen = {
  versuche: 4,
  wartezeitenMs: [1500, 4000, 8000],
};

export function getDocsRobust<T = DocumentData>(
  q: Query<T>,
  optionen: WiederholungsOptionen = {}
): Promise<QuerySnapshot<T>> {
  return mitWiederholung(() => getDocsFromServer(q), {
    ...STANDARD,
    ...optionen,
    // Schon beim ersten Fehlversuch den Hinweis "Schwache Verbindung" anzeigen
    onWiederholung: (naechster, gesamt, fehler) => {
      meldeVerbindungsproblem();
      optionen.onWiederholung?.(naechster, gesamt, fehler);
    },
  });
}
