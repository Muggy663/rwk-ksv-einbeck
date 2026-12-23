// src/lib/km/mannschaft-verschieben.ts
// Schützen per Drag-and-drop zwischen Mannschaften verschieben (reine Logik, ohne Server und UI).
// Beim Verschieben darf die Ziel-Mannschaft kurz überfüllt sein (z. B. 4 statt 3 Schützen).
// Die Oberfläche zeigt das rot an, damit niemand vergisst, danach einen Schützen wieder herauszunehmen.
import { MANNSCHAFT_MAX_SCHUETZEN } from './mannschaft-bearbeiten';

/** Mehr Schützen als normal erlaubt, die eine Mannschaft beim Verschieben vorübergehend haben darf. */
export const MANNSCHAFT_MAX_BEIM_VERSCHIEBEN = MANNSCHAFT_MAX_SCHUETZEN + 1;

export function istUeberfuellt(schuetzenIds: readonly string[] | undefined | null): boolean {
  return (schuetzenIds?.length ?? 0) > MANNSCHAFT_MAX_SCHUETZEN;
}

export interface VerschiebungErgebnis {
  /** Neue Liste der Quell-Mannschaft (null: es gibt keine Quelle, der Schütze kam aus "Noch ohne Mannschaft"). */
  von: string[] | null;
  /** Neue Liste der Ziel-Mannschaft (null: der Schütze wird nur entfernt, "Noch ohne Mannschaft"). */
  nach: string[] | null;
  fehler?: string;
}

/**
 * Berechnet die neuen Schützenlisten. `von`/`nach` sind die bisherigen Listen oder null.
 * Reihenfolge der übrigen Schützen bleibt erhalten, der verschobene Schütze kommt ans Ende des Ziels.
 */
export function berechneVerschiebung(
  von: readonly string[] | null,
  nach: readonly string[] | null,
  schuetzeId: string
): VerschiebungErgebnis {
  if (!schuetzeId) return { von: null, nach: null, fehler: 'Es wurde kein Schütze angegeben.' };
  if (von === null && nach === null) return { von: null, nach: null, fehler: 'Quelle und Ziel fehlen.' };
  if (von !== null && !von.includes(schuetzeId)) {
    return { von: null, nach: null, fehler: 'Der Schütze steht nicht mehr in der Ausgangs-Mannschaft. Bitte lade die Seite neu.' };
  }
  if (nach !== null && nach.includes(schuetzeId)) {
    return { von: null, nach: null, fehler: 'Der Schütze steht schon in dieser Mannschaft.' };
  }
  return {
    von: von === null ? null : von.filter(id => id !== schuetzeId),
    nach: nach === null ? null : [...nach, schuetzeId],
  };
}
