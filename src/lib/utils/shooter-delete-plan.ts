// Reine Logik für das Löschen von Schützen: welche Mannschaften müssen danach bereinigt werden?
// (Das Löschen selbst läuft über die Admin-API, die Mannschaften bereinigt der Client per arrayRemove.)

export interface DeleteShooterRef {
  id: string;
  teamIds?: string[];
}

export interface DeleteTeamRef {
  id: string;
  shooterIds?: string[];
}

/**
 * Liefert teamId -> zu entfernende Schützen-IDs. Berücksichtigt sowohl shooter.teamIds
 * als auch die tatsächlichen shooterIds der Mannschaften (beides kann auseinanderlaufen).
 */
export function ermittleTeamBereinigung(
  geloeschteIds: string[],
  shooters: DeleteShooterRef[],
  teams: DeleteTeamRef[]
): Map<string, string[]> {
  const geloescht = new Set(geloeschteIds);
  const result = new Map<string, Set<string>>();
  const add = (teamId: string, shooterId: string) => {
    if (!teamId || typeof teamId !== 'string' || teamId.trim() === '') return;
    const set = result.get(teamId) ?? new Set<string>();
    set.add(shooterId);
    result.set(teamId, set);
  };
  for (const s of shooters) {
    if (!geloescht.has(s.id)) continue;
    (s.teamIds || []).forEach(t => add(t, s.id));
  }
  for (const t of teams) {
    (t.shooterIds || []).forEach(sid => { if (geloescht.has(sid)) add(t.id, sid); });
  }
  const out = new Map<string, string[]>();
  result.forEach((set, teamId) => out.set(teamId, Array.from(set)));
  return out;
}
