// src/lib/utils/shooter-cleanup.ts
// Reine Logik für die Bereinigung der Schützen-Sammlung (ohne Datenbankzugriff, testbar).

export interface CleanupShooter {
  id: string;
  [key: string]: any;
}

function norm(value: unknown): string {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Gruppiert nur nach clubId + Name + Geburtsjahr. Datensätze mit fehlendem Merkmal werden nie gruppiert. */
export function duplicateKey(s: CleanupShooter): string | null {
  const clubId = norm(s.clubId ?? s.rwkClubId ?? s.kmClubId);
  const fullName =
    s.firstName || s.lastName ? `${norm(s.firstName)} ${norm(s.lastName)}`.trim() : norm(s.name);
  const birthYear = norm(s.birthYear);
  if (!clubId || !fullName || !birthYear) return null;
  return `${clubId}|${fullName}|${birthYear}`;
}

/**
 * Liefert die zu löschenden Datensätze. Pro Gruppe bleibt immer mindestens ein Datensatz erhalten:
 * bevorzugt ein RWK-Teilnehmer (rwkClubId), sonst der Datensatz mit der kleinsten ID.
 * RWK-Teilnehmer werden nie gelöscht.
 */
export function findDuplicatesToDelete(shooters: CleanupShooter[]): CleanupShooter[] {
  const groups = new Map<string, CleanupShooter[]>();
  for (const s of shooters) {
    const key = duplicateKey(s);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(s);
    groups.set(key, list);
  }
  const toDelete: CleanupShooter[] = [];
  groups.forEach((group) => {
    if (group.length < 2) return;
    const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
    const keeper = sorted.find((s) => s.rwkClubId) ?? sorted[0];
    for (const s of sorted) {
      if (s.id === keeper.id || s.rwkClubId) continue;
      toDelete.push(s);
    }
  });
  return toDelete;
}

/** Excel-Importe: Datensätze mit createdAt, aber ohne RWK-Zuordnung. */
export function findImportsToDelete(shooters: CleanupShooter[]): CleanupShooter[] {
  return shooters.filter((s) => s.createdAt && !s.rwkClubId);
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
