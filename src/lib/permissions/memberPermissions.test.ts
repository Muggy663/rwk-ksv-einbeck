import { describe, it, expect } from 'vitest';
import { derivePermissions } from './memberPermissions';

describe('derivePermissions: Vereine von Sportleitern', () => {
  it('Sportleiter A + Mannschaftsführer B: nur Verein A', () => {
    const p = derivePermissions({ clubRoles: { A: 'SPORTLEITER', B: 'MANNSCHAFTSFUEHRER' } }, 'x@y.de');
    expect(p.role).toBe('sportleiter');
    expect(p.canEdit).toBe(true);
    expect(p.allowedClubIds).toEqual(['A']);
  });
  it('reiner Sportleiter bleibt unverändert', () => {
    const p = derivePermissions({ clubRoles: { A: 'SPORTLEITER' } }, 'x@y.de');
    expect(p.allowedClubIds).toEqual(['A']);
  });
  it('Verein ohne Rolleneintrag (nur representedClubs) ist NICHT erlaubt', () => {
    const p = derivePermissions({ representedClubs: ['A', 'C'], clubRoles: { A: 'SPORTLEITER' } }, 'x@y.de');
    expect(p.allowedClubIds).toEqual(['A']);
  });
  it('Admin und KM-Orga sehen alle Vereine', () => {
    const a = derivePermissions({ platformRole: 'SUPER_ADMIN' }, 'x@y.de');
    expect(a.role).toBe('admin');
    expect(a.canViewAllClubs).toBe(true);
    const k = derivePermissions({ kvRoles: { kv1: 'KV_KM_ORGA' } }, 'x@y.de');
    expect(k.role).toBe('km_orga');
    expect(k.canViewAllClubs).toBe(true);
  });
  it('Mannschaftsführer hat keine Rechte', () => {
    const p = derivePermissions({ clubRoles: { B: 'MANNSCHAFTSFUEHRER' } }, 'x@y.de');
    expect(p.role).toBe('mannschaftsfuehrer');
    expect(p.canViewMembers).toBe(false);
    expect(p.canEdit).toBe(false);
    expect(p.allowedClubIds).toEqual([]);
  });
});
