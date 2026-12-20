import { describe, it, expect } from 'vitest';
import {
  istKMOrga,
  istKMSportleiter,
  kmVereineFuerNutzer,
  schuetzeVereinsIds,
  pruefeMeldungsZugriff,
  moeglicheMeldungenCollections,
  parseMeldungenCollection,
} from './meldung-rechte';

const sportleiter = { isOrga: false, clubIds: ['clubA'] };
const orga = { isOrga: true, clubIds: [] as string[] };

const schuetzeA = { id: 's1', clubId: 'clubA' };
const schuetzeB = { id: 's2', clubId: 'clubB' };

// 22.12.2026 12:00 Berlin (offen) und 26.12.2026 00:30 Berlin (abgelaufen, Frist 25.12.)
const IM_FENSTER = new Date(Date.UTC(2026, 11, 22, 11, 0, 0));
const NACH_FRIST = new Date(Date.UTC(2026, 11, 25, 23, 30, 0));

const saisonLD = { status: 'aktiv', disziplinTyp: 'LD', meldeschluss: '25.12.2026' };

describe('istKMOrga', () => {
  it('erkennt Admin und KM-Orga in allen Varianten', () => {
    expect(istKMOrga({ platformRole: 'SUPER_ADMIN' })).toBe(true);
    expect(istKMOrga({ role: 'km_organisator' })).toBe(true);
    expect(istKMOrga({ role: 'admin' })).toBe(true);
    expect(istKMOrga({ kvRole: 'KV_KM_ORGA' })).toBe(true);
    expect(istKMOrga({ kvRole: 'KV_WETTKAMPFLEITER' })).toBe(true);
    expect(istKMOrga({ kvRoles: { x: 'KM_ORGANISATOR' } })).toBe(true);
  });
  it('Sportleiter und Mannschaftsführer sind keine Orga', () => {
    expect(istKMOrga({ clubRoles: { clubA: 'SPORTLEITER' } })).toBe(false);
    expect(istKMOrga({ clubRoles: { clubA: 'MANNSCHAFTSFUEHRER' } })).toBe(false);
    expect(istKMOrga(null)).toBe(false);
    expect(istKMOrga({})).toBe(false);
  });
});

describe('schuetzeVereinsIds', () => {
  it('sammelt alle Vereinsfelder inkl. Startrechte, ohne Duplikate und Leerwerte', () => {
    expect(
      schuetzeVereinsIds({ clubId: 'a', kmClubId: 'b', rwkClubId: 'a', kmStartrechte: { luftwaffen: 'c', x: '' } }).sort()
    ).toEqual(['a', 'b', 'c']);
  });
  it('liefert leer ohne Schütze', () => {
    expect(schuetzeVereinsIds(null)).toEqual([]);
    expect(schuetzeVereinsIds({})).toEqual([]);
  });
});

describe('pruefeMeldungsZugriff', () => {
  it('Admin/Orga darf immer (auch nach Meldeschluss, fremde Schützen, inaktive Saison)', () => {
    const r = pruefeMeldungsZugriff({
      nutzer: orga,
      schuetze: schuetzeB,
      saison: { status: 'archiviert', disziplinTyp: 'LD', meldeschluss: '01.01.2020' },
      jetzt: NACH_FRIST,
    });
    expect(r.ok).toBe(true);
  });

  it('Sportleiter darf für Schützen des eigenen Vereins im Meldefenster', () => {
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: saisonLD, jetzt: IM_FENSTER }).ok).toBe(true);
  });

  it('Sportleiter darf NICHT für Schützen eines fremden Vereins', () => {
    const r = pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeB, saison: saisonLD, jetzt: IM_FENSTER });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(403);
  });

  it('Startrecht für den eigenen Verein genügt (wie in der Oberfläche)', () => {
    const s = { clubId: 'clubB', kmStartrechte: { luftwaffen: 'clubA' } };
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: s, saison: saisonLD, jetzt: IM_FENSTER }).ok).toBe(true);
  });

  it('nach Meldeschluss gesperrt, am Fristtag um 23:59 Uhr noch erlaubt', () => {
    const spaet = new Date(Date.UTC(2026, 11, 25, 22, 59, 0)); // 23:59 Berlin
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: saisonLD, jetzt: spaet }).ok).toBe(true);
    const r = pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: saisonLD, jetzt: NACH_FRIST });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(403);
  });

  it('nicht aktive Saison (vorbereitung/archiviert) ist für Sportleiter gesperrt', () => {
    for (const status of ['vorbereitung', 'archiviert', '']) {
      const r = pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: { ...saisonLD, status }, jetzt: IM_FENSTER });
      expect(r.ok, `status=${status}`).toBe(false);
    }
  });

  it('Status "Aktiv" (große Schreibweise) gilt wie "aktiv"', () => {
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: { ...saisonLD, status: 'Aktiv' }, jetzt: IM_FENSTER }).ok).toBe(true);
  });

  it('Disziplin muss zum Saison-Typ passen (Blasrohr in Luftdruck ja, 25 m Pistole nein)', () => {
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: saisonLD, disziplin: { spoNummer: '12.10' }, jetzt: IM_FENSTER }).ok).toBe(true);
    const r = pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: saisonLD, disziplin: { spoNummer: '2.40' }, jetzt: IM_FENSTER });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(400);
  });

  it('Pistole-Saison akzeptiert 25 m Pistole, aber kein Luftgewehr', () => {
    const kkp = { status: 'aktiv', disziplinTyp: 'KKP', meldeschluss: '25.12.2026' };
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: kkp, disziplin: { spoNummer: '2.40' }, jetzt: IM_FENSTER }).ok).toBe(true);
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: kkp, disziplin: { spoNummer: '1.10' }, jetzt: IM_FENSTER }).ok).toBe(false);
  });

  it('unbekannte Disziplin-Nummer blockiert nicht (kann nicht beurteilt werden)', () => {
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: saisonLD, disziplin: { spoNummer: undefined }, jetzt: IM_FENSTER }).ok).toBe(true);
  });

  it('ohne ermittelbare Saison wird für Nicht-Orga abgelehnt, Orga darf weiter', () => {
    const r1 = pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeA, saison: null, jetzt: NACH_FRIST });
    expect(r1.ok).toBe(false);
    if (!r1.ok) {
      expect(r1.status).toBe(403);
      expect(r1.error).toContain('Die Saison konnte nicht geprüft werden');
    }
    expect(pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: schuetzeB, saison: null, jetzt: NACH_FRIST }).ok).toBe(false);
    expect(pruefeMeldungsZugriff({ nutzer: { isOrga: true, clubIds: [] }, schuetze: null, saison: null }).ok).toBe(true);
  });

  it('fehlender Schütze wird für Nicht-Orga abgelehnt', () => {
    const r = pruefeMeldungsZugriff({ nutzer: sportleiter, schuetze: null, saison: saisonLD, jetzt: IM_FENSTER });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(404);
  });
});

describe('Meldungs-Collections', () => {
  it('enthält 2026, 2027 und künftige Jahre ohne Codeänderung', () => {
    const l = moeglicheMeldungenCollections(new Date(Date.UTC(2026, 10, 1)));
    expect(l).toContain('km_meldungen_2026_kk');
    expect(l).toContain('km_meldungen_2027_ld');
    expect(l).toContain('km_meldungen_2028_kkp');
  });
  it('parst Collection-Namen', () => {
    expect(parseMeldungenCollection('km_meldungen_2027_ld')).toEqual({ jahr: 2027, typ: 'LD' });
    expect(parseMeldungenCollection('km_meldungen_2026_kkp')).toEqual({ jahr: 2026, typ: 'KKP' });
    expect(parseMeldungenCollection('km_meldungen')).toBeNull();
  });
});

describe('Rollen in der KM: Sportleiter ja, Mannschaftsführer nein', () => {
  it('istKMSportleiter erkennt nur die Rolle SPORTLEITER', () => {
    expect(istKMSportleiter({ clubRoles: { a: 'SPORTLEITER' } })).toBe(true);
    expect(istKMSportleiter({ clubRoles: { a: 'MANNSCHAFTSFUEHRER' } })).toBe(false);
    expect(istKMSportleiter({ clubRoles: { a: 'MANNSCHAFTSFUEHRER', b: 'SPORTLEITER' } })).toBe(true);
    expect(istKMSportleiter({ role: 'vereinsvertreter' })).toBe(false);
    expect(istKMSportleiter({ clubRoles: {} })).toBe(false);
    expect(istKMSportleiter(null)).toBe(false);
  });

  it('kmVereineFuerNutzer: Sportleiter bekommt seinen Verein', () => {
    expect(kmVereineFuerNutzer({ clubRoles: { a: 'SPORTLEITER' } })).toEqual(['a']);
  });

  it('kmVereineFuerNutzer: ein Verein mit anderer Rolle zählt nicht (Sportleiter in A, Mannschaftsführer in B)', () => {
    expect(kmVereineFuerNutzer({ clubRoles: { a: 'SPORTLEITER', b: 'MANNSCHAFTSFUEHRER' } })).toEqual(['a']);
  });

  it('kmVereineFuerNutzer: Verein nur über representedClubs, ohne Rolle SPORTLEITER, zählt nicht', () => {
    expect(kmVereineFuerNutzer({ representedClubs: ['a', 'b'], clubRoles: { a: 'SPORTLEITER' } })).toEqual(['a']);
  });

  it('kmVereineFuerNutzer: reiner Mannschaftsführer hat keinen Verein', () => {
    expect(kmVereineFuerNutzer({ clubRoles: { a: 'MANNSCHAFTSFUEHRER' } })).toEqual([]);
  });
});