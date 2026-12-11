import { describe, it, expect } from 'vitest';
import {
  bewerteEintrag, gruppenSchluessel, gruppenLabel, gruppiere, mittelProSchuss, gruppenRangliste,
  besteEintraege, besteJeGruppe, trainingVsWettkampf, verlaufPunkte, wochentagsVerteilung,
  zeitraumOptionen, filterZeitraum, gruppenOptionen, filterGruppe, disziplinVerteilung, type StatistikEintrag,
} from './statistik-auswertung';

let zaehler = 0;
function eintrag(p: Partial<StatistikEintrag> & { tag?: string }): StatistikEintrag {
  const [j, m, t] = (p.tag ?? '2025-03-10').split('-').map(Number);
  zaehler += 1;
  return {
    id: `e${zaehler}`,
    datum: new Date(j, m - 1, t, 12),
    typ: 'training',
    disziplin: 'KK liegend 50m',
    schussAnzahl: 60,
    ergebnis: 600,
    ...p,
  };
}

describe('Gruppen', () => {
  it('Schlüssel und Label enthalten Disziplin und Schusszahl', () => {
    const k = gruppenSchluessel({ disziplin: 'KK liegend 50m', schussAnzahl: 60 });
    expect(gruppenLabel(k)).toBe('KK liegend 50m · 60 Schuss');
    expect(gruppenLabel(gruppenSchluessel({ disziplin: 'LG', schussAnzahl: 0 }))).toBe('LG · Schusszahl unbekannt');
  });

  it('trennt gleiche Disziplin mit unterschiedlicher Schusszahl', () => {
    const g = gruppiere([eintrag({ schussAnzahl: 30, ergebnis: 300 }), eintrag({ schussAnzahl: 60, ergebnis: 590 }), eintrag({ schussAnzahl: 60, ergebnis: 580 })]);
    expect(g).toHaveLength(2);
    expect(g[0].schussAnzahl).toBe(60);
    expect(g[0].durchschnitt).toBe(585);
    expect(g[1].durchschnitt).toBe(300);
  });

  it('Gruppe mit nur ungültigen Einträgen hat keinen Durchschnitt, zählt aber in anzahl', () => {
    const g = gruppiere([eintrag({ schussAnzahl: 0, ergebnis: 300 }), eintrag({ schussAnzahl: 0, ergebnis: 0 })]);
    expect(g).toHaveLength(1);
    expect(g[0].anzahl).toBe(2);
    expect(g[0].gueltig).toBe(0);
    expect(g[0].durchschnitt).toBeNull();
    expect(g[0].durchschnittProSchuss).toBeNull();
  });

  it('leere Eingabe liefert leere Listen', () => {
    expect(gruppiere([])).toEqual([]);
    expect(besteJeGruppe([])).toEqual([]);
    expect(gruppenRangliste([])).toEqual([]);
  });
});

describe('Ringe pro Schuss', () => {
  it('mittelt nur gültige Einträge', () => {
    const m = mittelProSchuss([eintrag({ schussAnzahl: 60, ergebnis: 600 }), eintrag({ schussAnzahl: 30, ergebnis: 270 }), eintrag({ schussAnzahl: 0, ergebnis: 500 })]);
    expect(m.n).toBe(2);
    expect(m.wert).toBeCloseTo((10 + 9) / 2, 6);
    expect(m.mitZehntel).toBe(false);
  });

  it('nutzt Zehntel nur, wenn alle gültigen Einträge Zehntel haben', () => {
    const mit = eintrag({ ergebnis: 600, ergebnisZehntel: 612 });
    const ohne = eintrag({ ergebnis: 600 });
    expect(mittelProSchuss([mit, mit]).mitZehntel).toBe(true);
    expect(mittelProSchuss([mit, mit]).wert).toBeCloseTo(10.2, 6);
    expect(mittelProSchuss([mit, ohne]).mitZehntel).toBe(false);
    expect(mittelProSchuss([mit, ohne]).wert).toBeCloseTo(10, 6);
  });

  it('Rangliste sortiert nach Ringen pro Schuss, nicht nach Gesamtringen', () => {
    const r = gruppenRangliste([
      eintrag({ disziplin: 'A', schussAnzahl: 60, ergebnis: 540 }),
      eintrag({ disziplin: 'B', schussAnzahl: 20, ergebnis: 190 }),
    ]);
    expect(r.map(x => x.disziplin)).toEqual(['B', 'A']);
  });

  it('bewerteEintrag liest Bearbeiten-Variante (ergebnis = Zehntel)', () => {
    const b = bewerteEintrag(eintrag({ ergebnis: 337.5, ergebnisGanzeRinge: 337, schussAnzahl: 40 }));
    expect(b.ganz).toBe(337);
    expect(b.zehntel).toBe(337.5);
    expect(b.wert).toBe(337.5);
    expect(b.gueltig).toBe(true);
  });
});

describe('Beste Ergebnisse', () => {
  it('Top 5 je Gruppe, ungültige entfallen', () => {
    const liste = [
      ...[590, 580, 570, 560, 550, 540, 0].map(r => eintrag({ ergebnis: r })),
      eintrag({ schussAnzahl: 30, ergebnis: 299 }),
    ];
    const g = besteJeGruppe(liste);
    expect(g).toHaveLength(2);
    const g60 = g.find(x => x.label.includes('60'))!;
    expect(g60.eintraege.map(e => e.wert)).toEqual([590, 580, 570, 560, 550]);
    expect(g60.eintraege[0].rang).toBe(1);
    expect(besteEintraege([eintrag({ ergebnis: 0 })])).toEqual([]);
  });
});

describe('Training vs. Wettkampf', () => {
  it('kein Vergleich, wenn eine Seite leer ist', () => {
    const r = trainingVsWettkampf([eintrag({ typ: 'training' })]);
    expect(r.vergleichMoeglich).toBe(false);
    expect(r.trend).toBeNull();
    expect(r.wettkampf.anzahl).toBe(0);
    expect(r.wettkampf.proSchuss).toBeNull();
  });

  it('vergleicht Ringe pro Schuss', () => {
    const r = trainingVsWettkampf([
      eintrag({ typ: 'training', schussAnzahl: 60, ergebnis: 540 }),
      eintrag({ typ: 'wettkampf', schussAnzahl: 30, ergebnis: 285 }),
    ]);
    expect(r.trend).toBe('wettkampf-besser');
    expect(r.training.proSchuss).toBeCloseTo(9, 6);
    expect(r.wettkampf.proSchuss).toBeCloseTo(9.5, 6);
  });

  it('gleich bei gleichem Wert', () => {
    const r = trainingVsWettkampf([eintrag({ typ: 'training', ergebnis: 540 }), eintrag({ typ: 'wettkampf', ergebnis: 540 })]);
    expect(r.trend).toBe('gleich');
  });
});

describe('Verlauf', () => {
  it('sortiert, lässt ungültige weg und wählt Y je Modus', () => {
    const l = [
      eintrag({ tag: '2025-03-12', ergebnis: 300, schussAnzahl: 30 }),
      eintrag({ tag: '2025-03-10', ergebnis: 590, schussAnzahl: 60 }),
      eintrag({ tag: '2025-03-11', ergebnis: 0 }),
    ];
    const p = verlaufPunkte(l, 'proSchuss');
    expect(p.map(x => x.datumKurz)).toEqual(['10.03.25', '12.03.25']);
    expect(p[0].y).toBe(9.83);
    expect(verlaufPunkte(l, 'ergebnis').map(x => x.y)).toEqual([590, 300]);
    expect(verlaufPunkte([], 'ergebnis')).toEqual([]);
  });
});

describe('Verteilungen', () => {
  it('Wochentage: verschiedene Schießtage, Mo..So', () => {
    // 2025-03-10 ist Montag, 2025-03-16 Sonntag
    const w = wochentagsVerteilung([eintrag({ tag: '2025-03-10' }), eintrag({ tag: '2025-03-10' }), eintrag({ tag: '2025-03-17' }), eintrag({ tag: '2025-03-16' })]);
    expect(w[0]).toEqual({ tag: 'Mo', anzahl: 2 });
    expect(w[6]).toEqual({ tag: 'So', anzahl: 1 });
  });

  it('Disziplinverteilung in Prozent', () => {
    const v = disziplinVerteilung([eintrag({ disziplin: 'A' }), eintrag({ disziplin: 'A' }), eintrag({ disziplin: 'B' }), eintrag({ disziplin: 'B' })]);
    expect(v.map(x => x.prozent)).toEqual([50, 50]);
    expect(disziplinVerteilung([])).toEqual([]);
  });
});

describe('Zeitraum und Gruppenfilter', () => {
  const jetzt = new Date(2026, 5, 15, 12);
  const daten = [
    eintrag({ tag: '2026-06-01', disziplin: 'A' }),
    eintrag({ tag: '2025-09-01', disziplin: 'B' }),
    eintrag({ tag: '2024-02-01', disziplin: 'C' }),
  ];

  it('Optionen enthalten Kalenderjahre aus den Daten mit Start und Ende', () => {
    const o = zeitraumOptionen(daten, jetzt);
    expect(o.map(x => x.value)).toEqual(['30tage', '12monate', 'jahr:2026', 'jahr:2025', 'jahr:2024', 'alle']);
    expect(o.find(x => x.value === 'jahr:2025')!.label).toBe('Jahr 2025 (01.01. – 31.12.2025)');
    expect(o[0].label).toContain('16.05.2026');
    expect(o[1].label).toContain('15.06.2025');
  });

  it('filtert Zeiträume', () => {
    expect(filterZeitraum(daten, '30tage', jetzt)).toHaveLength(1);
    expect(filterZeitraum(daten, '12monate', jetzt)).toHaveLength(2);
    expect(filterZeitraum(daten, 'jahr:2024', jetzt)).toHaveLength(1);
    expect(filterZeitraum(daten, 'alle', jetzt)).toHaveLength(3);
    expect(filterZeitraum(daten, 'jahr:2020', jetzt)).toHaveLength(0);
  });

  it('Disziplinoptionen nur aus dem gefilterten Zeitraum', () => {
    const opt = gruppenOptionen(filterZeitraum(daten, '12monate', jetzt));
    expect(opt.map(o => o.label)).toEqual(['A · 60 Schuss', 'B · 60 Schuss']);
    expect(filterGruppe(daten, 'A|60')).toHaveLength(1);
    expect(filterGruppe(daten, 'alle')).toHaveLength(3);
  });
});
