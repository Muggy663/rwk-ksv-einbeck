import { istMeldeschlussAbgelaufen, type SaisonLike, meldeschlussIstVollstaendig } from '@/lib/utils/km-meldeschluss';
import { deriveUserClubIds } from '@/lib/clubs/userClubs';
import { typKuerzel } from '@/lib/km/saison';
import { istDisziplinFuerTyp, parseSpoNummer, type KMSaisonTyp } from '@/lib/utils/km-disziplin-filter';

/**
 * Serverseitige Prüfung für KM-Meldungen (anlegen, ändern, löschen).
 *
 * Ziel: Der Server setzt genau die Regeln durch, die die Oberfläche heute schon
 * anwendet. Vorher galten sie nur im Browser; wer die API direkt aufrief, konnte
 * sie umgehen (fremde Schützen, abgelaufener Meldeschluss, falsche Saison).
 *
 * Admin und KM-Orga sind ausgenommen (wie in der Oberfläche).
 */

/** Wer ist KM-Orga bzw. Admin? Entspricht useKMAuth (isKMAdmin / isKMOrganisator). */
export function istKMOrga(p: any | null | undefined): boolean {
  if (!p) return false;
  const kvRoles = p.kvRoles && typeof p.kvRoles === 'object' ? Object.values(p.kvRoles) : [];
  const kvRoleValues = [...kvRoles, ...(typeof p.kvRole === 'string' && p.kvRole ? [p.kvRole] : [])];
  return (
    p.platformRole === 'SUPER_ADMIN' ||
    p.role === 'superadmin' ||
    p.role === 'admin' ||
    p.role === 'km_organisator' ||
    kvRoleValues.includes('KV_WETTKAMPFLEITER') ||
    kvRoleValues.includes('KV_KM_ORGA') ||
    kvRoleValues.includes('KM_ORGANISATOR')
  );
}

/**
 * Ist der Nutzer Sportleiter (in mindestens einem Verein)? Nur Sportleiter und
 * Admin/KM-Orga dürfen KM-Meldungen und KM-Mannschaften ändern. Mannschaftsführer nicht.
 * Entspricht useKMAuth (isSportleiter).
 */
export function istKMSportleiter(p: any | null | undefined): boolean {
  if (!p || !p.clubRoles || typeof p.clubRoles !== 'object') return false;
  return Object.values(p.clubRoles).includes('SPORTLEITER');
}

/**
 * Vereine, für die der Nutzer in der KM handeln darf: nur solche, in denen er ausdrücklich die Rolle
 * SPORTLEITER hat. Ein Verein als Mannschaftsführer oder nur über representedClubs zählt nicht.
 * Die Oberfläche (useKMAuth) nutzt dieselbe Funktion.
 */
export function kmVereineFuerNutzer(p: any | null | undefined): string[] {
  const rollen: Record<string, string> = p && p.clubRoles && typeof p.clubRoles === 'object' ? p.clubRoles : {};
  return deriveUserClubIds(p).filter((id) => rollen[id] === 'SPORTLEITER');
}

/**
 * Alle Vereine, zu denen ein Schütze für die KM zählen kann. Entspricht der Regel
 * in /km/meldungen (rwkClubId, clubId, kmClubId und die Startrechte je Disziplin).
 */
export function schuetzeVereinsIds(s: any | null | undefined): string[] {
  if (!s) return [];
  const startrechte = s.kmStartrechte && typeof s.kmStartrechte === 'object' ? Object.values(s.kmStartrechte) : [];
  const ids = [s.rwkClubId, s.clubId, s.kmClubId, ...startrechte].filter(
    (c): c is string => typeof c === 'string' && c.trim() !== ''
  );
  return Array.from(new Set(ids));
}

export interface KMNutzerKontext {
  isOrga: boolean;
  /** Vereine des Nutzers (zentral abgeleitet, wie in der Oberfläche). */
  clubIds: string[];
}

export type ZugriffsErgebnis = { ok: true } | { ok: false; status: number; error: string };

export interface MeldungsPruefung {
  nutzer: KMNutzerKontext;
  /** Schütze der Meldung; null = nicht gefunden. */
  schuetze: any | null;
  /** Saison der Meldung; null = nicht ermittelbar (dann lehnt die Prüfung für Nicht-Orga ab). */
  saison: (SaisonLike & { status?: string }) | null;
  /** Nur beim Anlegen: Disziplin, die zur Saison passen muss. */
  disziplin?: { spoNummer?: string } | null;
  jetzt?: Date;
}

export function pruefeMeldungsZugriff(p: MeldungsPruefung): ZugriffsErgebnis {
  // Admin und KM-Orga: keine Einschränkung.
  if (p.nutzer.isOrga) return { ok: true };

  if (!p.schuetze) {
    return { ok: false, status: 404, error: 'Schütze nicht gefunden.' };
  }

  const vereine = schuetzeVereinsIds(p.schuetze);
  if (!vereine.some((id) => p.nutzer.clubIds.includes(id))) {
    return { ok: false, status: 403, error: 'Dieser Schütze gehört nicht zu deinem Verein.' };
  }

  if (!p.saison) {
    return { ok: false, status: 403, error: 'Die Saison konnte nicht geprüft werden. Bitte später erneut versuchen.' };
  }
  {
    if (String(p.saison.status || '').toLowerCase() !== 'aktiv') {
      return { ok: false, status: 403, error: 'Diese Saison ist nicht aktiv. Melden ist hier nicht möglich.' };
    }
    if (!meldeschlussIstVollstaendig(p.saison.meldeschluss)) {
      return { ok: false, status: 403, error: 'Für diese Saison ist kein gültiger Meldeschluss hinterlegt. Bitte die KM-Orga informieren.' };
    }
    if (istMeldeschlussAbgelaufen(p.saison, p.jetzt)) {
      return {
        ok: false,
        status: 403,
        error: 'Der Meldeschluss ist abgelaufen. Änderungen sind nur noch über die KM-Orga möglich.',
      };
    }
    // Gleiche Ableitung wie bei der Collection (auch "Luftdruck", "kk" usw.), sonst würde die Prüfung still entfallen
    const typ = (typKuerzel(p.saison.disziplinTyp) || '').toUpperCase();
    if (p.disziplin && (typ === 'KK' || typ === 'LD' || typ === 'KKP') && parseSpoNummer(p.disziplin.spoNummer)) {
      if (!istDisziplinFuerTyp(p.disziplin.spoNummer, typ as KMSaisonTyp)) {
        return { ok: false, status: 400, error: 'Diese Disziplin gehört nicht zur gewählten Saison.' };
      }
    }
  }

  return { ok: true };
}

/**
 * Mögliche Collections, in denen eine Meldung liegen kann (km_meldungen_{Jahr}_{kk|kkp|ld}).
 * Dynamisch statt fest eingebauter Jahre, damit neue Saisons (z. B. 2028) ohne
 * Codeänderung funktionieren.
 */
export function moeglicheMeldungenCollections(jetzt: Date = new Date()): string[] {
  const bis = jetzt.getFullYear() + 2;
  const liste: string[] = [];
  // Rückfall ohne feste Jahreszahl: die letzten sechs Jahre bis zwei Jahre voraus
  for (let jahr = jetzt.getFullYear() - 6; jahr <= bis; jahr++) {
    for (const typ of ['kk', 'kkp', 'ld']) liste.push(`km_meldungen_${jahr}_${typ}`);
  }
  return liste;
}

/** Zerlegt "km_meldungen_2027_ld" in Jahr und Saison-Typ; sonst null. */
export function parseMeldungenCollection(name: string): { jahr: number; typ: 'KK' | 'KKP' | 'LD' } | null {
  const m = /^km_meldungen_(\d{4})_(kk|kkp|ld)$/.exec(name);
  if (!m) return null;
  return { jahr: parseInt(m[1], 10), typ: m[2].toUpperCase() as 'KK' | 'KKP' | 'LD' };
}
