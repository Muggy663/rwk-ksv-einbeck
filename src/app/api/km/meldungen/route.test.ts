// Zeigt: Eine neue Saison (hier 2031) funktioniert ohne Codeänderung, VM-Ergebnisse werden
// serverseitig normalisiert, und ohne ladbare Saison wird für Nicht-Orga abgelehnt.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

type Doc = { exists: boolean; id: string; data: () => any };
const store = vi.hoisted(() => ({
  docs: {} as Record<string, any>,
  genutzteCollections: [] as string[],
  angelegt: [] as Array<{ collection: string; id: string; daten: any }>,
  auth: { ok: true, isOrga: true, email: 'orga@test.de', uid: 'u1', clubIds: [] as string[] } as any,
}));

function dokument(pfad: string): Doc {
  const daten = store.docs[pfad];
  return { exists: daten !== undefined, id: pfad.split('/').pop()!, data: () => daten };
}

vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: (name: string) => {
      store.genutzteCollections.push(name);
      return {
        doc: (id: string) => ({
          get: async () => dokument(`${name}/${id}`),
          create: async (daten: any) => { store.angelegt.push({ collection: name, id, daten }); },
        }),
        where: () => ({ where: () => ({ get: async () => ({ empty: true, docs: [] }) }) }),
        get: async () => ({ docs: [] }),
      };
    },
  },
}));
vi.mock('firebase-admin/firestore', () => ({ FieldValue: { serverTimestamp: () => 'ZEIT' } }));
vi.mock('@/lib/auth/api-auth', () => ({
  requireKMSchreibzugriff: async () => store.auth,
  requireKMAuth: async () => store.auth,
}));
vi.mock('@/lib/utils/altersklassen', () => ({ ermittleEinzelklasse: () => 'Herren I' }));

import { POST, GET } from './route';

function postAnfrage(body: unknown) {
  return new NextRequest('http://localhost/api/km/meldungen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const grundBody = { schuetzeId: 's1', disziplinId: 'd1', saisonId: 'saison-neu' };

beforeEach(() => {
  store.genutzteCollections.length = 0;
  store.angelegt.length = 0;
  store.auth = { ok: true, isOrga: true, email: 'orga@test.de', uid: 'u1', clubIds: [] };
  store.docs = {
    'km_saisons/saison-neu': { jahr: 2031, disziplinTyp: 'LD', status: 'aktiv', name: 'Beliebiger Name' },
    'km_disziplinen/d1': { spoNummer: '1.10', schusszahlen: [{ schusszahl: 40 }] },
    'shooters/s1': { clubId: 'c1', birthYear: 1980, gender: 'male' },
  };
});

describe('POST /api/km/meldungen mit einer Saison 2031', () => {
  it('legt die Meldung in km_meldungen_2031_ld an und speichert das VM-Ergebnis als Zahl', async () => {
    const res = await POST(postAnfrage({ ...grundBody, vmErgebnis: { ringe: '387,5', bemerkung: 'ok' } }));
    expect(res.status).toBe(200);
    expect(store.angelegt).toHaveLength(1);
    expect(store.angelegt[0].collection).toBe('km_meldungen_2031_ld');
    expect(store.angelegt[0].daten.vmErgebnis).toEqual({ ringe: 387.5, bemerkung: 'ok' });
    expect(store.angelegt[0].daten.jahr).toBe(2031);
    expect(store.angelegt[0].daten.saison).toBe('2031');
  });

  it('nutzt das gespeicherte collectionName der Saison', async () => {
    store.docs['km_saisons/saison-neu'] = { jahr: 2031, disziplinTyp: 'LD', collectionName: 'km_meldungen_2031_ld', status: 'aktiv' };
    await POST(postAnfrage(grundBody));
    expect(store.angelegt[0].collection).toBe('km_meldungen_2031_ld');
  });

  it('akzeptiert eine Zahl, kürzt Anmerkung auf 500 Zeichen und erzwingt Text', async () => {
    await POST(postAnfrage({ ...grundBody, vmErgebnis: 380, anmerkung: 'a'.repeat(800) }));
    expect(store.angelegt[0].daten.vmErgebnis.ringe).toBe(380);
    expect(store.angelegt[0].daten.anmerkung).toHaveLength(500);
    store.angelegt.length = 0;
    await POST(postAnfrage({ ...grundBody, anmerkung: { x: 1 } }));
    expect(store.angelegt[0].daten.anmerkung).toBe('');
  });

  it('lehnt ein ungültiges VM-Ergebnis mit 400 ab und speichert nichts', async () => {
    const res = await POST(postAnfrage({ ...grundBody, vmErgebnis: { ringe: 'viele' } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Das VM-Ergebnis ist keine gültige Zahl.');
    expect(store.angelegt).toHaveLength(0);
  });

  it('lehnt zu viele Ringe für die Schusszahl ab', async () => {
    const res = await POST(postAnfrage({ ...grundBody, vmErgebnis: '500' }));
    expect(res.status).toBe(400);
    expect(store.angelegt).toHaveLength(0);
  });

  it('meldet einen verständlichen Fehler, wenn der Saison Jahr oder Typ fehlt (kein Raten)', async () => {
    store.docs['km_saisons/saison-neu'] = { jahr: 2031, status: 'aktiv', name: 'Kleinkaliber 2031' };
    const res = await POST(postAnfrage(grundBody));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Jahr oder Disziplin-Typ/);
    expect(store.angelegt).toHaveLength(0);
  });

  it('lehnt Nicht-Orga ab, wenn die Saison nicht geladen werden kann (403)', async () => {
    store.auth = { ok: true, isOrga: false, email: 'sl@test.de', uid: 'u2', clubIds: ['c1'] };
    delete store.docs['km_saisons/saison-neu'];
    const res = await POST(postAnfrage(grundBody));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('Die Saison konnte nicht geprüft werden. Bitte später erneut versuchen.');
    expect(store.angelegt).toHaveLength(0);
  });

  it('meldet für Orga eine fehlende Saison mit 400', async () => {
    delete store.docs['km_saisons/saison-neu'];
    const res = await POST(postAnfrage(grundBody));
    expect(res.status).toBe(400);
  });
});

describe('GET /api/km/meldungen', () => {
  it('liest für eine Saison 2031 (KKP) aus km_meldungen_2031_kkp', async () => {
    store.docs['km_saisons/kkp'] = { jahr: 2031, disziplinTyp: 'KKP', name: 'Egal' };
    const res = await GET(new NextRequest('http://localhost/api/km/meldungen?saison=kkp'));
    expect(res.status).toBe(200);
    expect(store.genutzteCollections).toContain('km_meldungen_2031_kkp');
  });

  it('antwortet mit 400, wenn der Saison der Typ fehlt', async () => {
    store.docs['km_saisons/ohne'] = { jahr: 2031, name: 'Luftdruck 2031' };
    const res = await GET(new NextRequest('http://localhost/api/km/meldungen?saison=ohne'));
    expect(res.status).toBe(400);
  });

  it('liest ohne Saison alle drei Typen des angefragten Jahres', async () => {
    await GET(new NextRequest('http://localhost/api/km/meldungen?jahr=2031'));
    expect(store.genutzteCollections).toEqual(
      expect.arrayContaining(['km_meldungen_2031_kk', 'km_meldungen_2031_kkp', 'km_meldungen_2031_ld'])
    );
  });
});
