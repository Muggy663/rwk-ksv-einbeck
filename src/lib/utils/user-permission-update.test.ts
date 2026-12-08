import { describe, it, expect } from 'vitest';
import { buildPermissionChanges, formFieldsFromPermission, type ExistingPermission } from './user-permission-update';

const bestehend: ExistingPermission = {
  email: 'a@b.de',
  displayName: 'A B',
  kvRoles: { einbeck: 'KV_KM_ORGA', northeim: 'KV_KM_ORGA' },
  kvRole: 'KV_KM_ORGA',
  clubId: 'c1',
  representedClubs: ['c1', 'c2'],
  clubRoles: { c1: 'SPORTLEITER', c2: 'MANNSCHAFTSFUEHRER' },
  emailVerifiedByAdmin: false,
};

describe('formFieldsFromPermission', () => {
  it('liest die Rolle je Verein', () => {
    const f = formFieldsFromPermission(bestehend);
    expect(f.clubRolesByClub).toEqual({ c1: 'SPORTLEITER', c2: 'MANNSCHAFTSFUEHRER' });
    expect(f.selectedClubIds).toEqual(['c1', 'c2']);
  });
});

describe('buildPermissionChanges', () => {
  it('unverändertes Formular ändert nichts', () => {
    const { changes } = buildPermissionChanges({
      uid: 'u', email: 'a@b.de', displayName: 'A B',
      form: formFieldsFromPermission(bestehend), existing: bestehend,
    });
    expect(changes).toEqual({});
  });

  it('ändert nur die Rolle eines Vereins und lässt die andere unberührt', () => {
    const form = formFieldsFromPermission(bestehend);
    form.clubRolesByClub.c2 = 'SPORTLEITER';
    const { changes } = buildPermissionChanges({ uid: 'u', email: 'a@b.de', displayName: 'A B', form, existing: bestehend });
    expect(changes).toEqual({ clubRoles: { c1: 'SPORTLEITER', c2: 'SPORTLEITER' } });
  });

  it('erhält kvRoles, solange die KV-Rolle nicht geändert wird', () => {
    const form = formFieldsFromPermission(bestehend);
    const { changes } = buildPermissionChanges({ uid: 'u', email: 'neu@b.de', displayName: 'A B', form, existing: bestehend });
    expect(changes.kvRoles).toBeUndefined();
    expect(changes.email).toBe('neu@b.de');
  });

  it('setzt bei geänderter KV-Rolle alle bestehenden Schlüssel, nicht nur einbeck', () => {
    const form = formFieldsFromPermission(bestehend);
    form.kvRole = 'KV_WETTKAMPFLEITER';
    const { changes } = buildPermissionChanges({ uid: 'u', email: 'a@b.de', displayName: 'A B', form, existing: bestehend });
    expect(changes.kvRoles).toEqual({ einbeck: 'KV_WETTKAMPFLEITER', northeim: 'KV_WETTKAMPFLEITER' });
  });

  it('setzt emailVerifiedByAdmin nicht automatisch', () => {
    const form = formFieldsFromPermission(bestehend);
    const r = buildPermissionChanges({ uid: 'u', email: 'a@b.de', displayName: 'A B', form, existing: bestehend });
    expect(r.changes.emailVerifiedByAdmin).toBeUndefined();
    expect(r.setEmailVerifiedAt).toBe(false);
    form.emailVerifiedByAdmin = true;
    const r2 = buildPermissionChanges({ uid: 'u', email: 'a@b.de', displayName: 'A B', form, existing: bestehend });
    expect(r2.changes.emailVerifiedByAdmin).toBe(true);
    expect(r2.setEmailVerifiedAt).toBe(true);
  });

  it('Neuanlage: Standard-KV-Schlüssel einbeck und nur gewählte Rollen', () => {
    const { changes } = buildPermissionChanges({
      uid: 'u', email: 'n@b.de', displayName: '',
      form: {
        platformRole: 'NO_PLATFORM_ROLE', kvRole: 'KV_KM_ORGA', selectedClubIds: ['c1', 'c2'],
        clubRolesByClub: { c1: 'SPORTLEITER', c2: 'NO_CLUB_ROLE' }, emailVerifiedByAdmin: false,
      },
      existing: null,
    });
    expect(changes.kvRoles).toEqual({ einbeck: 'KV_KM_ORGA' });
    expect(changes.clubRoles).toEqual({ c1: 'SPORTLEITER' });
    expect(changes.platformRole).toBeUndefined();
    expect(changes.emailVerifiedByAdmin).toBeUndefined();
  });
});
