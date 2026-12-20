// src/lib/km/saison.ts
// EINE Stelle, die aus einer KM-Saison ableitet, wo ihre Meldungen liegen und ob Mannschaften
// geändert werden dürfen. Keine festen Jahreszahlen: Eine neue Saison (z. B. 2031) funktioniert
// sofort, weil alles aus den Saison-Daten (jahr, disziplinTyp, collectionName) kommt.
import { istMeldeschlussAbgelaufen, meldeschlussIstVollstaendig, type SaisonLike } from '@/lib/utils/km-meldeschluss';

export type SaisonKuerzel = 'kk' | 'kkp' | 'ld';

export interface KmSaison extends SaisonLike {
  collectionName?: string;
  status?: string;
}

const COLLECTION_MUSTER = /^km_meldungen_\d{4}_(kk|kkp|ld)$/;

/** "KK" | "KKP" | "LD" (beliebige Schreibweise) -> "kk" | "kkp" | "ld", sonst null. */
export function typKuerzel(typ: unknown): SaisonKuerzel | null {
  const t = String(typ ?? '').trim().toLowerCase();
  if (t === 'kk' || t === 'kleinkaliber') return 'kk';
  if (t === 'kkp' || t === 'kleinkaliberpistole' || t === 'kleinkaliber pistole') return 'kkp';
  if (t === 'ld' || t === 'luftdruck') return 'ld';
  return null;
}

/**
 * Collection mit den Meldungen einer Saison. Bevorzugt das gespeicherte `collectionName`
 * (neue Saisons), sonst km_meldungen_{jahr}_{typ} aus Jahr und Disziplin-Typ.
 * Null, wenn beides fehlt: Aufrufer müssen dann einen Fehler melden und dürfen NICHT raten.
 */
export function meldungenCollectionFuerSaison(saison: KmSaison | null | undefined): string | null {
  if (!saison) return null;
  const gespeichert = typeof saison.collectionName === 'string' ? saison.collectionName.trim() : '';
  if (COLLECTION_MUSTER.test(gespeichert)) return gespeichert;
  const kuerzel = typKuerzel(saison.disziplinTyp);
  const jahr = Number(saison.jahr);
  if (!kuerzel || !Number.isInteger(jahr) || jahr < 2000 || jahr > 2100) return null;
  return `km_meldungen_${jahr}_${kuerzel}`;
}

export class KmSaisonFehler extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'KmSaisonFehler';
  }
}

/** Wie meldungenCollectionFuerSaison, wirft aber einen verständlichen Fehler statt null. */
export function meldungenCollectionOderFehler(saison: KmSaison | null | undefined): string {
  const c = meldungenCollectionFuerSaison(saison);
  if (!c) throw new KmSaisonFehler('Für diese Saison fehlen Jahr oder Disziplin-Typ. Bitte in der KM-Orga unter „Saisons“ ergänzen.');
  return c;
}

export function istSaisonAktiv(saison: KmSaison | null | undefined): boolean {
  return String(saison?.status || '').toLowerCase() === 'aktiv';
}

export type Pruefung = { ok: true } | { ok: false; status: number; error: string };

/**
 * Dürfen Mannschaften dieser Saison geändert werden (anlegen, ändern, löschen, generieren)?
 * Admin/KM-Orga: immer. Sportleiter: nur in einer aktiven Saison bis zum Meldeschluss.
 * Kann die Saison nicht geladen werden, wird für Sportleiter abgelehnt (nie stillschweigend erlaubt).
 */
export function pruefeMannschaftenAenderbar(
  saison: KmSaison | null | undefined,
  nutzer: { isOrga: boolean },
  jetzt: Date = new Date()
): Pruefung {
  if (nutzer.isOrga) return { ok: true };
  if (!saison) return { ok: false, status: 403, error: 'Die Saison konnte nicht geprüft werden. Bitte später erneut versuchen.' };
  if (!istSaisonAktiv(saison)) return { ok: false, status: 403, error: 'Diese Saison ist nicht aktiv. Mannschaften können hier nicht geändert werden.' };
  // Ohne gültiges Datum lässt sich die Frist nicht prüfen: dann nicht erlauben (nie still offen lassen)
  if (!meldeschlussIstVollstaendig(saison.meldeschluss)) {
    return { ok: false, status: 403, error: 'Für diese Saison ist kein gültiger Meldeschluss hinterlegt. Bitte die KM-Orga informieren.' };
  }
  if (istMeldeschlussAbgelaufen(saison, jetzt)) {
    return { ok: false, status: 403, error: 'Der Meldeschluss ist abgelaufen. Mannschaften kann nur noch die KM-Orga ändern.' };
  }
  return { ok: true };
}
