// POST /api/shooters: Schützen anlegen dürfen nur Admin, KM-Orga und Sportleiter (Sportleiter nur im eigenen Verein).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const store = vi.hoisted(() => ({
  user: { uid: 'u1', email: 'x@test.de' } as any,
  perms: { role: 'none', canViewMembers: false, canEdit: false, canViewAllClubs: false, allowedClubIds: [] as string[] } as any,
  angelegt: [] as any[],
}));

vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: () => ({
      add: async (daten: any) => { store.angelegt.push(daten); return { id: 'neu1' }; },
    }),
  },
}));
vi.mock('firebase-admin/firestore', () => ({ FieldValue: { serverTimestamp: () => 'ZEIT' } }));
vi.mock('@/lib/auth/api-auth', () => ({ verifyApiAuth: async () => store.user }));
vi.mock('@/app/api/members/route', () => ({ getServerMemberPermissions: async () => store.perms }));

import { POST } from './route';

const body = { firstName: 'Max', lastName: 'Muster', birthYear: 1980, gender: 'male', clubId: 'v1' };
const anfrage = (b: unknown = body) => new NextRequest('http://localhost/api/shooters', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(b),
});

beforeEach(() => {
  store.angelegt.length = 0;
  store.user = { uid: 'u1', email: 'x@test.de' };
  store.perms = { role: 'none', canViewMembers: false, canEdit: false, canViewAllClubs: false, allowedClubIds: [] };
});

describe('POST /api/shooters', () => {
  it('lehnt ohne Anmeldung ab (401)', async () => {
    store.user = null;
    expect((await POST(anfrage())).status).toBe(401);
    expect(store.angelegt).toHaveLength(0);
  });

  it('lehnt angemeldete Nutzer ohne Bearbeitungsrecht ab (403), z. B. Schießnachweis-Konten', async () => {
    const res = await POST(anfrage());
    expect(res.status).toBe(403);
    expect(store.angelegt).toHaveLength(0);
  });

  it('lässt einen Sportleiter nur im eigenen Verein anlegen', async () => {
    store.perms = { role: 'sportleiter', canViewMembers: true, canEdit: true, canViewAllClubs: false, allowedClubIds: ['v1'] };
    expect((await POST(anfrage({ ...body, clubId: 'v2' }))).status).toBe(403);
    expect(store.angelegt).toHaveLength(0);
    expect((await POST(anfrage())).status).toBe(200);
    expect(store.angelegt).toHaveLength(1);
  });

  it('lässt Admin und KM-Orga in jedem Verein anlegen', async () => {
    store.perms = { role: 'admin', canViewMembers: true, canEdit: true, canViewAllClubs: true, allowedClubIds: [] };
    expect((await POST(anfrage({ ...body, clubId: 'irgendeiner' }))).status).toBe(200);
  });
});
