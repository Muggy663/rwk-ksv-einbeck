import { describe, it, expect } from 'vitest';
import {
  parseMeldeschluss,
  istMeldeschlussAbgelaufen,
  sortiereSaisons,
  kalendertagBerlin,
  meldeschlussKalendertag,
  meldeschlussIstVollstaendig,
  saisonAnzeigeText,
  type SaisonLike,
} from './km-meldeschluss';

describe('parseMeldeschluss', () => {
  it('gibt null bei fehlendem oder leerem Wert', () => {
    expect(parseMeldeschluss(undefined)).toBeNull();
    expect(parseMeldeschluss(null)).toBeNull();
    expect(parseMeldeschluss('')).toBeNull();
    expect(parseMeldeschluss('   ')).toBeNull();
  });

  it('parst ISO-Format YYYY-MM-DD als Ende des Tages in UTC', () => {
    const d = parseMeldeschluss('2026-11-01');
    expect(d).not.toBeNull();
    // Ende des Kalendertags in UTC
    expect(d!.getUTCFullYear()).toBe(2026);
    expect(d!.getUTCMonth()).toBe(10); // November = Index 10
    expect(d!.getUTCDate()).toBe(1);
    expect(d!.getUTCHours()).toBe(23);
    expect(d!.getUTCMinutes()).toBe(59);
    expect(d!.getUTCSeconds()).toBe(59);
  });

  it('parst deutsches Format DD.MM.YYYY', () => {
    const d = parseMeldeschluss('01.11.2025');
    expect(d).not.toBeNull();
    expect(d!.getUTCFullYear()).toBe(2025);
    expect(d!.getUTCMonth()).toBe(10);
    expect(d!.getUTCDate()).toBe(1);
    expect(d!.getUTCHours()).toBe(23);
  });

  it('gibt bei unvollständigen Daten (ohne Jahr, zweistelliges Jahr) null zurück', () => {
    expect(parseMeldeschluss('15.12.')).toBeNull();
    expect(parseMeldeschluss('15.12')).toBeNull();
    expect(parseMeldeschluss('15.12.26')).toBeNull();
  });
  it('gibt bei nicht existierenden Daten null zurück', () => {
    expect(parseMeldeschluss('31.02.2027')).toBeNull();
    expect(parseMeldeschluss('2027-13-01')).toBeNull();
    expect(parseMeldeschluss('29.02.2028')).not.toBeNull(); // Schaltjahr
    expect(parseMeldeschluss('29.02.2027')).toBeNull();
  });
  it('toleriert Leerzeichen in den Teilen', () => {
    const d = parseMeldeschluss(' 05 . 03 . 2026 ');
    expect(d).not.toBeNull();
    expect(d!.getUTCDate()).toBe(5);
    expect(d!.getUTCMonth()).toBe(2); // März
    expect(d!.getUTCFullYear()).toBe(2026);
  });

  it('gibt null bei unbrauchbaren Werten', () => {
    expect(parseMeldeschluss('abc')).toBeNull();
    expect(parseMeldeschluss('32')).toBeNull(); // nur ein Teil
    expect(parseMeldeschluss('xx.yy.')).toBeNull();
  });
});

describe('istMeldeschlussAbgelaufen', () => {
  it('ist false ohne gültigen Meldeschluss', () => {
    expect(istMeldeschlussAbgelaufen({})).toBe(false);
    expect(istMeldeschlussAbgelaufen(null)).toBe(false);
    expect(istMeldeschlussAbgelaufen({ meldeschluss: '' })).toBe(false);
  });

  it('ist false am Meldeschluss-Tag selbst (Ende des Tages)', () => {
    const saison: SaisonLike = { meldeschluss: '2026-11-01' };
    // Mittags am Stichtag → noch nicht abgelaufen
    const jetzt = new Date(Date.UTC(2026, 10, 1, 12, 0, 0));
    expect(istMeldeschlussAbgelaufen(saison, jetzt)).toBe(false);
  });

  it('ist true am Tag nach dem Meldeschluss', () => {
    const saison: SaisonLike = { meldeschluss: '2026-11-01' };
    const jetzt = new Date(Date.UTC(2026, 10, 2, 0, 0, 1));
    expect(istMeldeschlussAbgelaufen(saison, jetzt)).toBe(true);
  });
});

describe('sortiereSaisons', () => {
  const jetzt = new Date(Date.UTC(2026, 5, 1)); // 1. Juni 2026

  it('verändert das Eingabe-Array nicht', () => {
    const input: SaisonLike[] = [
      { name: 'B', jahr: 2025 },
      { name: 'A', jahr: 2026 },
    ];
    const copy = [...input];
    sortiereSaisons(input, jetzt);
    expect(input).toEqual(copy);
  });

  it('listet aktive (Meldeschluss offen) vor abgelaufenen', () => {
    const aktiv: SaisonLike = { name: 'Aktiv', jahr: 2026, meldeschluss: '2026-12-31' };
    const abgelaufen: SaisonLike = { name: 'Alt', jahr: 2026, meldeschluss: '2026-01-01' };
    const sortiert = sortiereSaisons([abgelaufen, aktiv], jetzt);
    expect(sortiert[0].name).toBe('Aktiv');
    expect(sortiert[1].name).toBe('Alt');
  });

  it('sortiert innerhalb gleicher Aktivität nach Jahr absteigend', () => {
    const a: SaisonLike = { name: 'A', jahr: 2024 };
    const b: SaisonLike = { name: 'B', jahr: 2026 };
    const c: SaisonLike = { name: 'C', jahr: 2025 };
    const sortiert = sortiereSaisons([a, b, c], jetzt);
    expect(sortiert.map((s) => s.jahr)).toEqual([2026, 2025, 2024]);
  });

  it('sortiert bei gleichem Jahr alphabetisch nach Name', () => {
    const sortiert = sortiereSaisons(
      [
        { name: 'Zebra', jahr: 2026 },
        { name: 'Alpha', jahr: 2026 },
      ],
      jetzt
    );
    expect(sortiert.map((s) => s.name)).toEqual(['Alpha', 'Zebra']);
  });
});

describe('saisonAnzeigeText', () => {
  const jetzt = new Date(Date.UTC(2026, 5, 1));

  it('zeigt Name mit Disziplin-Typ', () => {
    expect(saisonAnzeigeText({ name: 'Saison 2026', disziplinTyp: 'KK' }, jetzt)).toBe(
      'Saison 2026 (KK)'
    );
  });

  it('zeigt nur den Namen ohne Disziplin-Typ', () => {
    expect(saisonAnzeigeText({ name: 'Saison 2026' }, jetzt)).toBe('Saison 2026');
  });

  it('hängt Hinweis an, wenn Meldeschluss vorbei ist', () => {
    const text = saisonAnzeigeText(
      { name: 'Saison 2026', meldeschluss: '2026-01-01' },
      jetzt
    );
    expect(text).toContain('Meldeschluss vorbei');
  });
});

describe('Meldeschluss gilt bis 23:59 Uhr deutscher Zeit', () => {
  const saison: SaisonLike = { meldeschluss: '25.12.2026' };

  it('Winterzeit: 23:59:59 am Fristtag ist noch offen, 00:00 am Folgetag abgelaufen', () => {
    // Berlin = UTC+1 im Dezember
    expect(istMeldeschlussAbgelaufen(saison, new Date(Date.UTC(2026, 11, 25, 22, 59, 59)))).toBe(false);
    expect(istMeldeschlussAbgelaufen(saison, new Date(Date.UTC(2026, 11, 25, 23, 0, 0)))).toBe(true);
  });

  it('Winterzeit: 00:30 Uhr am Folgetag ist abgelaufen (früher fälschlich noch offen)', () => {
    // 26.12. 00:30 Berlin = 25.12. 23:30 UTC
    expect(istMeldeschlussAbgelaufen(saison, new Date(Date.UTC(2026, 11, 25, 23, 30, 0)))).toBe(true);
  });

  it('Sommerzeit: 23:59:59 am Fristtag ist noch offen, 00:00 am Folgetag abgelaufen', () => {
    // Berlin = UTC+2 im Juli
    const sommer: SaisonLike = { meldeschluss: '15.07.2026' };
    expect(istMeldeschlussAbgelaufen(sommer, new Date(Date.UTC(2026, 6, 15, 21, 59, 59)))).toBe(false);
    expect(istMeldeschlussAbgelaufen(sommer, new Date(Date.UTC(2026, 6, 15, 22, 0, 0)))).toBe(true);
  });

  it('am Morgen des Fristtags und am Tag davor ist offen', () => {
    expect(istMeldeschlussAbgelaufen(saison, new Date(Date.UTC(2026, 11, 25, 0, 5, 0)))).toBe(false);
    expect(istMeldeschlussAbgelaufen(saison, new Date(Date.UTC(2026, 11, 24, 12, 0, 0)))).toBe(false);
  });

  it('gleiche Antwort für ISO- und deutsches Datumsformat', () => {
    const jetzt = new Date(Date.UTC(2026, 11, 25, 23, 30, 0));
    expect(istMeldeschlussAbgelaufen({ meldeschluss: '2026-12-25' }, jetzt)).toBe(
      istMeldeschlussAbgelaufen({ meldeschluss: '25.12.2026' }, jetzt)
    );
  });

  it('unbrauchbare Fristen blockieren nie (kein Meldeschluss = offen)', () => {
    const jetzt = new Date(Date.UTC(2030, 0, 1));
    expect(istMeldeschlussAbgelaufen({ meldeschluss: '15.12.20252025' }, jetzt)).toBe(false);
    expect(istMeldeschlussAbgelaufen({ meldeschluss: '31.13.2026' }, jetzt)).toBe(false);
    expect(istMeldeschlussAbgelaufen({ meldeschluss: 'bald' }, jetzt)).toBe(false);
  });
});

describe('kalendertagBerlin / meldeschlussKalendertag', () => {
  it('liefert den Berliner Kalendertag unabhängig von UTC', () => {
    expect(kalendertagBerlin(new Date(Date.UTC(2026, 11, 25, 23, 30, 0)))).toBe('2026-12-26');
    expect(kalendertagBerlin(new Date(Date.UTC(2026, 6, 15, 21, 59, 0)))).toBe('2026-07-15');
  });

  it('wandelt Fristen in Kalendertage um', () => {
    expect(meldeschlussKalendertag('25.12.2026')).toBe('2026-12-25');
    expect(meldeschlussKalendertag('2026-02-03')).toBe('2026-02-03');
    expect(meldeschlussKalendertag('5.3.2027')).toBe('2027-03-05');
    expect(meldeschlussKalendertag('15.12.', new Date(Date.UTC(2026, 5, 1)))).toBeNull();
    expect(meldeschlussKalendertag('15.12.26')).toBeNull();
    expect(meldeschlussKalendertag('')).toBeNull();
    expect(meldeschlussKalendertag('99.99.2026')).toBeNull();
  });
});
describe('meldeschlussIstVollstaendig', () => {
  it('akzeptiert nur vollständige, echte Daten', () => {
    expect(meldeschlussIstVollstaendig('25.12.2026')).toBe(true);
    expect(meldeschlussIstVollstaendig('5.3.2027')).toBe(true);
    expect(meldeschlussIstVollstaendig('2026-12-25')).toBe(true);
    expect(meldeschlussIstVollstaendig('25.12.')).toBe(false);
    expect(meldeschlussIstVollstaendig('25.12.26')).toBe(false);
    expect(meldeschlussIstVollstaendig('31.04.2026')).toBe(false);
    expect(meldeschlussIstVollstaendig('')).toBe(false);
    expect(meldeschlussIstVollstaendig(undefined)).toBe(false);
  });
  it('unvollständiger Meldeschluss gilt nicht als abgelaufen und nicht als aktuelles Jahr', () => {
    expect(istMeldeschlussAbgelaufen({ meldeschluss: '01.01.' }, new Date(Date.UTC(2030, 5, 1)))).toBe(false);
  });
});
