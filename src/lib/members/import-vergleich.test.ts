import { describe, it, expect } from 'vitest';
import {
  parseGeburtsjahr,
  leseMitcomZeilen,
  ordneZu,
  berechneAenderungen,
  erstelleSchreibplan,
  NEU_ANLEGEN,
  type BestehendesMitglied,
  type ImportDatensatz,
} from './import-vergleich';

const jetzt = new Date(2031, 3, 1);

function ds(p: Partial<ImportDatensatz> = {}): ImportDatensatz {
  return { zeile: 2, vorname: 'Max', nachname: 'Muster', mitgliedsnummer: '', geburtsjahr: null, geschlecht: 'unknown', email: '', telefon: '', ...p };
}

describe('parseGeburtsjahr', () => {
  it('Kinder bis zum aktuellen Jahr sind gültig', () => {
    expect(parseGeburtsjahr('01.05.2022', jetzt).jahr).toBe(2022);
    expect(parseGeburtsjahr('2031-01-01', jetzt).jahr).toBe(2031);
  });
  it('Zukunft und zu alt sind Fehler, kein stilles Verwerfen', () => {
    const r = parseGeburtsjahr('01.01.2032', jetzt);
    expect(r.jahr).toBeNull();
    expect(r.fehler).toContain('2032');
    expect(parseGeburtsjahr('01.01.1850', jetzt).fehler).toBeTruthy();
  });
  it('Excel-Seriennummer und einfache Jahreszahl', () => {
    expect(parseGeburtsjahr(29221, jetzt).jahr).toBe(1980); // 01.01.1980
    expect(parseGeburtsjahr(1975, jetzt).jahr).toBe(1975);
  });
  it('leer ist kein Fehler, Text ohne Jahr schon', () => {
    expect(parseGeburtsjahr('', jetzt)).toEqual({ jahr: null });
    expect(parseGeburtsjahr(undefined, jetzt)).toEqual({ jahr: null });
    expect(parseGeburtsjahr('abc', jetzt).fehler).toBeTruthy();
  });
});

describe('leseMitcomZeilen', () => {
  const kopf = ['Nachname', 'Vorname', 'Verbandsnummer', 'Geburtsdatum', 'Geschlecht', 'Status', 'E-Mail Privat', 'Telefon Privat'];
  it('liest Zeilen, meldet Fehler und Überspringen mit Grund', () => {
    const r = leseMitcomZeilen(
      [
        kopf,
        ['Muster', 'Max', '080170131', '01.01.1980', 'm', 'Aktiv', 'a@b.de', '123'],
        ['Kind', 'Kai', '', '01.01.2022', 'm', 'Aktiv', '', ''],
        ['Zukunft', 'Zoe', '', '01.01.2040', 'w', 'Aktiv', '', ''],
        ['', 'Nurvorname', '', '', '', 'Aktiv', '', ''],
        ['Alt', 'Anna', '', '', 'w', 'Passiv', '', ''],
        ['Fremd', 'Fritz', '080990001', '', 'm', 'Aktiv', '', ''],
        [],
      ],
      { vereinsnummer: '017', jetzt }
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const d = r.datensaetze;
    expect(d).toHaveLength(6);
    expect(d[0]).toMatchObject({ mitgliedsnummer: '80170131', geburtsjahr: 1980, geschlecht: 'male', email: 'a@b.de', zeile: 2 });
    expect(d[1].geburtsjahr).toBe(2022);
    expect(d[1].fehler).toBeUndefined();
    expect(d[2].fehler).toContain('2040');
    expect(d[3].fehler).toBe('Der Nachname fehlt.');
    expect(d[4].ueberspringenGrund).toBeTruthy();
    expect(d[5].ueberspringenGrund).toContain('anderen Verein');
  });
  it('Fehler bei fehlenden Spalten', () => {
    const r = leseMitcomZeilen([['A', 'B'], ['x', 'y']]);
    expect(r.ok).toBe(false);
  });
});

const bestehende: BestehendesMitglied[] = [
  { id: 'a', firstName: 'Max', lastName: 'Muster', mitgliedsnummer: '80170131', birthYear: 1980, gender: 'male', email: 'alt@b.de', telefon: '' , isActive: true },
  { id: 'g', firstName: 'Gerd', lastName: 'Geloescht', birthYear: 1970, gender: 'male', isActive: false },
  { id: 'z1', firstName: 'Anna', lastName: 'Zwilling', birthYear: 1990, isActive: true },
  { id: 'z2', firstName: 'Anna', lastName: 'Zwilling', birthYear: 1990, isActive: true },
  { id: 'u', firstName: 'Uwe', lastName: 'Gleich', birthYear: 1960, gender: 'male', email: 'u@b.de', isActive: true },
];

describe('berechneAenderungen', () => {
  it('leere Felder füllen, abweichende Felder zeigen alt und neu', () => {
    const a = berechneAenderungen(
      ds({ mitgliedsnummer: '80170131', geburtsjahr: 1981, geschlecht: 'male', email: 'neu@b.de', telefon: '555' }),
      bestehende[0]
    );
    const nach = Object.fromEntries(a.map((x) => [x.feld, x]));
    expect(nach.birthYear).toMatchObject({ alt: '1980', neu: '1981', art: 'abweichung' });
    expect(nach.email).toMatchObject({ alt: 'alt@b.de', neu: 'neu@b.de', art: 'abweichung' });
    expect(nach.telefon).toMatchObject({ alt: '', neu: '555', art: 'fuellen' });
    expect(nach.gender).toBeUndefined();
    expect(nach.mitgliedsnummer).toBeUndefined();
  });
  it('leere Werte in der Datei löschen nichts', () => {
    expect(berechneAenderungen(ds({ vorname: 'Uwe', nachname: 'Gleich' }), bestehende[4])).toEqual([]);
  });
  it('führende 0 der Mitgliedsnummer ist kein Unterschied', () => {
    const a = berechneAenderungen(ds({ mitgliedsnummer: '80170131' }), { ...bestehende[0], mitgliedsnummer: '080170131' });
    expect(a.find((x) => x.feld === 'mitgliedsnummer')).toBeUndefined();
  });
});

describe('ordneZu', () => {
  it('bestimmt die Status', () => {
    const zeilen = ordneZu(
      [
        ds({ zeile: 2, mitgliedsnummer: '80170131', geburtsjahr: 1981 }), // Verbandsnummer, Abweichung
        ds({ zeile: 3, vorname: 'Neu', nachname: 'Person', geburtsjahr: 2018 }),
        ds({ zeile: 4, vorname: 'Uwe', nachname: 'Gleich', geburtsjahr: 1960, geschlecht: 'male', email: 'u@b.de' }),
        ds({ zeile: 5, vorname: 'Gerd', nachname: 'Geloescht', geburtsjahr: 1970 }),
        ds({ zeile: 6, vorname: 'Anna', nachname: 'Zwilling', geburtsjahr: 1990 }),
        ds({ zeile: 7, vorname: 'X', nachname: 'Y', fehler: 'kaputt' }),
        ds({ zeile: 8, vorname: 'Uwe', nachname: 'Gleich', geburtsjahr: 1960 }), // doppelt
      ],
      bestehende
    );
    expect(zeilen.map((z) => z.status)).toEqual(['abweichungen', 'neu', 'unveraendert', 'war_geloescht', 'unklar', 'fehler', 'fehler']);
    expect(zeilen[4].kandidatenIds).toEqual(['z1', 'z2']);
    expect(zeilen[6].grund).toContain('mehrfach');
  });
});

describe('erstelleSchreibplan', () => {
  const zeilen = () =>
    ordneZu(
      [
        ds({ zeile: 2, mitgliedsnummer: '80170131', geburtsjahr: 1981, telefon: '555' }),
        ds({ zeile: 3, vorname: 'Neu', nachname: 'Person', geburtsjahr: 2018, geschlecht: 'female' }),
        ds({ zeile: 4, vorname: 'Gerd', nachname: 'Geloescht', geburtsjahr: 1970, email: 'g@b.de' }),
        ds({ zeile: 5, vorname: 'Anna', nachname: 'Zwilling', geburtsjahr: 1990, email: 'anna@b.de' }),
      ],
      bestehende
    );

  it('Standard: leere Felder füllen, Abweichungen überspringen, Gelöschte nicht aktivieren', () => {
    const p = erstelleSchreibplan(zeilen(), {}, bestehende, 'club1');
    expect(p.neu).toHaveLength(1);
    expect(p.neu[0].daten).toMatchObject({ firstName: 'Neu', lastName: 'Person', birthYear: 2018, gender: 'female', clubId: 'club1', source: 'mitcom_import' });
    expect(p.aenderungen).toHaveLength(1);
    expect(p.aenderungen[0].id).toBe('a');
    expect(p.aenderungen[0].daten).toEqual({ telefon: '555' }); // Geburtsjahr abweichend: nicht übernommen
    expect(p.uebersprungen.map((u) => u.name)).toEqual(['Gerd Geloescht', 'Anna Zwilling']);
  });

  it('übernommene Abweichung und Wiederaktivierung nur auf Zustimmung', () => {
    const z = zeilen();
    const p = erstelleSchreibplan(
      z,
      { 0: { felder: { birthYear: true } }, 2: { reaktivieren: true }, 3: { auswahlId: 'z2' } },
      bestehende,
      'club1'
    );
    expect(p.aenderungen.find((s) => s.id === 'a')!.daten).toEqual({ birthYear: 1981, telefon: '555' });
    const g = p.aenderungen.find((s) => s.id === 'g')!;
    expect(g.daten).toMatchObject({ reaktivieren: true, email: 'g@b.de' });
    expect(g.reaktiviert).toBe(true);
    expect(p.aenderungen.find((s) => s.id === 'z2')!.daten).toEqual({ email: 'anna@b.de' });
  });

  it('unklar: als neue Person anlegen', () => {
    const p = erstelleSchreibplan(zeilen(), { 3: { auswahlId: NEU_ANLEGEN } }, bestehende, 'club1');
    expect(p.neu.map((n) => n.name)).toEqual(['Neu Person', 'Anna Zwilling']);
  });

  it('alle Abweichungen überspringen: Gelöschter mit Zustimmung ohne Felder wird nur reaktiviert', () => {
    const p = erstelleSchreibplan(zeilen(), { 0: { felder: { telefon: false } }, 2: { reaktivieren: true, felder: { email: false } } }, bestehende, 'club1');
    expect(p.aenderungen.map((s) => s.id)).toEqual(['g']);
    expect(p.aenderungen[0].daten).toEqual({ reaktivieren: true });
  });

  it('Fehlerzeilen kommen mit Grund in den Fehlerbericht', () => {
    const z = ordneZu([ds({ fehler: 'Geburtsjahr 2040 ist ungültig.' })], bestehende);
    const p = erstelleSchreibplan(z, {}, bestehende, 'club1');
    expect(p.fehler).toEqual([{ zeilenIndex: 0, name: 'Max Muster', grund: 'Geburtsjahr 2040 ist ungültig.' }]);
  });
});
