// Reine Logik für die Benutzerverwaltung: Formularwerte aus bestehenden Berechtigungen ableiten und
// beim Speichern nur geänderte Felder bestimmen (kein pauschales Überschreiben).

export interface PermissionFormFields {
  platformRole: string;
  kvRole: string;
  /** Rolle je Verein (clubId -> Rolle); 'NO_CLUB_ROLE' = keine Rolle */
  clubRolesByClub: Record<string, string>;
  selectedClubIds: string[];
  emailVerifiedByAdmin: boolean;
}

export interface ExistingPermission {
  email?: string;
  displayName?: string | null;
  platformRole?: string;
  kvRole?: string | null;
  kvRoles?: Record<string, string>;
  clubId?: string | null;
  representedClubs?: string[];
  clubRoles?: Record<string, string>;
  emailVerifiedByAdmin?: boolean;
}

export const NO_CLUB_ROLE = 'NO_CLUB_ROLE';

/** Ersten KV-Rollenwert bestimmen (Legacy-Einzelfeld oder Map). */
export function ersteKvRolle(data: ExistingPermission | null | undefined): string {
  if (!data) return 'NO_KV_ROLE';
  return data.kvRole || (Object.values(data.kvRoles || {})[0] as string | undefined) || 'NO_KV_ROLE';
}

/** Formularfelder aus bestehenden Berechtigungen ableiten (Rolle je Verein). */
export function formFieldsFromPermission(data: ExistingPermission): PermissionFormFields {
  const ids = new Set<string>();
  (data.representedClubs || []).forEach(id => ids.add(id));
  if (data.clubId) ids.add(data.clubId);
  Object.keys(data.clubRoles || {}).forEach(id => ids.add(id));
  const clubRolesByClub: Record<string, string> = {};
  ids.forEach(id => {
    clubRolesByClub[id] = data.clubRoles?.[id] || NO_CLUB_ROLE;
  });
  return {
    platformRole: data.platformRole || 'NO_PLATFORM_ROLE',
    kvRole: ersteKvRolle(data),
    clubRolesByClub,
    selectedClubIds: Array.from(ids),
    emailVerifiedByAdmin: data.emailVerifiedByAdmin === true,
  };
}

const gleich = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export interface PermissionUpdateInput {
  uid: string;
  email: string;
  displayName: string;
  form: PermissionFormFields;
  /** Bestehendes Dokument (vom Server gelesen) oder null, wenn es nicht existiert */
  existing: ExistingPermission | null;
}

/**
 * Bestimmt die zu schreibenden Felder. Bei bestehendem Dokument nur Felder, die sich ändern.
 * - clubRoles: je Verein die gewählte Rolle; abgewählte Vereine und Vereine ohne Rolle entfallen.
 * - kvRoles: bestehende Map bleibt unverändert, solange die KV-Rolle nicht geändert wurde.
 * - emailVerifiedByAdmin: nur wenn ausdrücklich gewählt (oder schon gesetzt).
 * Zeitstempel (lastUpdated/updatedAt/emailVerifiedAt) ergänzt der Aufrufer.
 */
export function buildPermissionChanges(input: PermissionUpdateInput): {
  changes: Record<string, unknown>;
  setEmailVerifiedAt: boolean;
} {
  const { existing, form } = input;
  const target: Record<string, unknown> = {};

  target.uid = input.uid;
  target.email = input.email;
  target.displayName = input.displayName || null;
  target.platformRole = form.platformRole !== 'NO_PLATFORM_ROLE' ? form.platformRole : null;

  // KV-Rolle
  const ursprKv = ersteKvRolle(existing);
  if (form.kvRole === ursprKv && existing) {
    // unverändert: bestehende Felder nicht anfassen
  } else if (form.kvRole !== 'NO_KV_ROLE') {
    const keys = Object.keys(existing?.kvRoles || {});
    const neu: Record<string, string> = {};
    (keys.length > 0 ? keys : ['einbeck']).forEach(k => { neu[k] = form.kvRole; });
    target.kvRole = form.kvRole;
    target.kvRoles = neu;
  } else {
    target.kvRole = null;
    target.kvRoles = {};
  }

  // Vereine und Rollen je Verein
  const ids = form.selectedClubIds;
  target.representedClubs = ids;
  target.clubId = ids.length > 0 ? (existing?.clubId && ids.includes(existing.clubId) ? existing.clubId : ids[0]) : null;
  const clubRoles: Record<string, string> = {};
  ids.forEach(id => {
    const rolle = form.clubRolesByClub[id];
    if (rolle && rolle !== NO_CLUB_ROLE) clubRoles[id] = rolle;
  });
  target.clubRoles = clubRoles;

  // E-Mail-Verifizierung
  const warVerifiziert = existing?.emailVerifiedByAdmin === true;
  let setEmailVerifiedAt = false;
  if (form.emailVerifiedByAdmin) {
    if (!warVerifiziert) {
      target.emailVerifiedByAdmin = true;
      setEmailVerifiedAt = true;
    }
  } else if (warVerifiziert) {
    target.emailVerifiedByAdmin = false;
  }

  if (!existing) {
    // platformRole nur bei Neuanlage weglassen, wenn keine Rolle gewählt
    if (target.platformRole === null) delete target.platformRole;
    return { changes: target, setEmailVerifiedAt };
  }

  const existingAsRecord = existing as Record<string, unknown>;
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(target)) {
    if (key === 'uid') continue; // Dokument-ID = UID, bei bestehenden Dokumenten nie ändern
    const alt = existingAsRecord[key];
    // fehlendes Feld und null gelten als gleich (kein unnötiges Schreiben)
    if (!gleich(alt, value)) changes[key] = value;
  }
  return { changes, setEmailVerifiedAt };
}
