import { describe, it, expect } from 'vitest';
import {
  erstellePlan,
  sortiereNachVmDannHash,
  stabilerHash,
  grundGruppeZuKlein,
  type PlanEingabe,
  type PlanMeldung,
  type PlanSchuetze,
  planSignatur,
} from './mannschaft-plan';
import type { KmAltersklasse } from '@/lib/utils/altersklassen';

const altersklassen: KmAltersklasse[] = [
  { name: 'Senioren I männl.', minAlter: 51, maxAlter: 55, geschlecht: 1 },
  { name: 'Senioren I weibl.', minAlter: 51, maxAlter: 55, geschlecht: 0 },
  { name: 'Senioren II männl.', minAlter: 56, maxAlter: 60, geschlecht: 1 },
];

const disziplinen = [
  { id: 'd-la', name: 'LG Auflage', spoNummer: '1.11', auflage: true },
  { id: 'd-bl', name: 'Blasrohr', spoNummer: '9.99', auflage: false },
  { id: 'd-lg', name: 'Lichtgewehr', spoNummer: '11.10', auflage: false },
];
const vereine = [{ id: 'v1', name: 'SV Eins' }, { id: 'v2', name: 'SV Zwei' }];

function schuetze(id: string, club = 'v1', extra: Partial<PlanSchuetze> = {}): PlanSchuetze {
  return { id, name: `S ${id}`, clubId: club, birthYear: 1972, gender: 'male', ...extra };
}
function meldung(schuetzeId: string, vm?: number, extra: Partial<PlanMeldung> = {}): PlanMeldung {
  return {
    schuetzeId,
    disziplinId: 'd-la',
    saisonId: 's1',
    altersklasse: 'Senioren I männl.',
    vmErgebnis: vm === undefined ? null : { ringe: vm },
    ...extra,
  };
}
function eingabe(over: Partial<PlanEingabe>): PlanEingabe {
  return {
    saisonId: 's1',
    saisonJahr: 2027,
    erlaubteVereine: null,
    meldungen: [],
    schuetzen: [],
    disziplinen,
    vereine,
    altersklassen,
    bestehendeTeams: [],
    ...over,
  };
}

describe('Sortierung nach VM-Ergebnis, dann stabiler Zufall', () => {
  it('stabilerHash liefert immer dasselbe', () => {
    expect(stabilerHash('s1|a')).toBe(stabilerHash('s1|a'));
    expect(stabilerHash('s1|a')).not.toBe(stabilerHash('s1|b'));
  });
  it('VM absteigend, danach ohne VM', () => {
    const r = sortiereNachVmDannHash(
      [
        { schuetzeId: 'a', vm: null },
        { schuetzeId: 'b', vm: 300 },
        { schuetzeId: 'c', vm: 350.5 },
        { schuetzeId: 'd', vm: null },
      ],
      's1'
    );
    expect(r.slice(0, 2).map(x => x.schuetzeId)).toEqual(['c', 'b']);
    expect(r.slice(2).map(x => x.schuetzeId).sort()).toEqual(['a', 'd']);
  });
  it('Reihenfolge hängt nicht von der Eingabereihenfolge ab', () => {
    const liste = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ schuetzeId: id, vm: null as number | null }));
    const a = sortiereNachVmDannHash(liste, 's1').map(x => x.schuetzeId);
    const b = sortiereNachVmDannHash([...liste].reverse(), 's1').map(x => x.schuetzeId);
    expect(a).toEqual(b);
  });
  it('andere Saison kann andere Reihenfolge ergeben', () => {
    const liste = Array.from({ length: 12 }, (_, i) => ({ schuetzeId: `x${i}`, vm: null as number | null }));
    const a = sortiereNachVmDannHash(liste, 's1').map(x => x.schuetzeId).join();
    const b = sortiereNachVmDannHash(liste, 's2').map(x => x.schuetzeId).join();
    expect(a).not.toBe(b);
  });
});

describe('erstellePlan', () => {
  it('bildet Teams in VM-Reihenfolge, Rest bleibt ohne Mannschaft', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const vm = [300, 310, 320, 330, 340];
    const plan = erstellePlan(eingabe({
      schuetzen: ids.map(i => schuetze(i)),
      meldungen: ids.map((i, k) => meldung(i, vm[k])),
    }));
    expect(plan.neueTeams).toHaveLength(1);
    expect(plan.neueTeams[0].schuetzen.map(s => s.id)).toEqual(['e', 'd', 'c']);
    expect(plan.neueTeams[0].name).toBe('SV Eins 1.11 Senioren I-II gemischt 1');
    expect(plan.neueTeams[0].vereinName).toBe('SV Eins');
    expect(plan.ohneMannschaft.map(o => o.schuetzeId).sort()).toEqual(['a', 'b']);
    expect(plan.ohneMannschaft[0].grund).toContain('bleibt übrig');
  });

  it('Vorschau und Anwenden sind identisch (deterministisch)', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const e = eingabe({ schuetzen: ids.map(i => schuetze(i)), meldungen: ids.map(i => meldung(i)) });
    expect(erstellePlan(e)).toEqual(erstellePlan(e));
  });

  it('zu kleine Gruppe: verständlicher Grund und kein Team', () => {
    const plan = erstellePlan(eingabe({
      schuetzen: [schuetze('a'), schuetze('b')],
      meldungen: [meldung('a'), meldung('b')],
    }));
    expect(plan.neueTeams).toHaveLength(0);
    expect(plan.ohneMannschaft).toHaveLength(2);
    expect(plan.ohneMannschaft[0].grund).toBe(
      'In der Gruppe Senioren I-II gemischt sind nur 2 Schützen gemeldet, für ein 3er-Team fehlt 1.'
    );
    expect(grundGruppeZuKlein('X', 1)).toBe('In der Gruppe X ist nur 1 Schütze gemeldet, für ein 3er-Team fehlen 2.');
  });

  it('Disziplin ohne Regeln und ohne Mannschaftswertung bekommen den passenden Grund', () => {
    const plan = erstellePlan(eingabe({
      schuetzen: [schuetze('a')],
      meldungen: [meldung('a', undefined, { disziplinId: 'd-bl' })],
    }));
    expect(plan.ohneMannschaft[0].grund).toBe('Für diese Disziplin sind keine Mannschaftsregeln hinterlegt.');
    const lg = erstellePlan(eingabe({
      schuetzen: [schuetze('a', 'v1', { birthYear: 2000 })],
      meldungen: [meldung('a', undefined, { disziplinId: 'd-lg', altersklasse: 'Herren I' })],
    }));
    expect(lg.ohneMannschaft[0].grund).toBe('Für diese Disziplin gibt es keine Mannschaftswertung.');
  });

  it('Klasse ohne Mannschaftsgruppe in dieser Disziplin', () => {
    const plan = erstellePlan(eingabe({
      schuetzen: [schuetze('a')],
      meldungen: [meldung('a', undefined, { altersklasse: 'Klasse die es nicht gibt' })],
    }));
    expect(plan.ohneMannschaft[0].grund).toBe('Für diese Altersklasse gibt es in dieser Disziplin keine Mannschaftsgruppe.');
  });

  it('Altersklasse wird berechnet, wenn die Meldung keine hat', () => {
    const ids = ['a', 'b', 'c'];
    const plan = erstellePlan(eingabe({
      schuetzen: ids.map(i => schuetze(i)),
      meldungen: ids.map(i => meldung(i, undefined, { altersklasse: null })),
    }));
    expect(plan.neueTeams).toHaveLength(1);
  });

  it('nur erlaubte Vereine werden gebildet, ersetzt und gemeldet', () => {
    const plan = erstellePlan(eingabe({
      erlaubteVereine: ['v1'],
      schuetzen: ['a', 'b', 'c'].map(i => schuetze(i, 'v1')).concat(['x', 'y', 'z'].map(i => schuetze(i, 'v2')), [schuetze('q', 'v2', { birthYear: undefined })]),
      meldungen: ['a', 'b', 'c', 'x', 'y', 'z', 'q'].map(i => meldung(i)),
      bestehendeTeams: [
        { id: 't1', name: 'alt 1', vereinId: 'v1', disziplinId: 'd-la', schuetzenIds: ['a'] },
        { id: 't2', name: 'alt 2', vereinId: 'v2', disziplinId: 'd-la', schuetzenIds: ['x'] },
        { id: 't3', name: 'fest 2', vereinId: 'v2', disziplinId: 'd-la', schuetzenIds: ['y'], fixiert: true },
      ],
    }));
    expect(plan.neueTeams.map(t => t.vereinId)).toEqual(['v1']);
    expect(plan.ersetzt.map(t => t.teamId)).toEqual(['t1']);
    expect(plan.ersetzt[0].schuetzen).toEqual(['S a']);
    expect(plan.bleibenFest).toEqual([]);
    expect(plan.uebersprungen).toEqual([]);
  });

  it('feste Mannschaften bleiben, ihre Schützen und Namen sind belegt', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const plan = erstellePlan(eingabe({
      schuetzen: ids.map(i => schuetze(i)),
      meldungen: ids.map(i => meldung(i)),
      bestehendeTeams: [{ id: 'f1', name: 'SV Eins 1.11 Senioren I-II gemischt 1', vereinId: 'v1', disziplinId: 'd-la', schuetzenIds: ['a', 'b', 'c'], fixiert: true }],
    }));
    expect(plan.bleibenFest).toEqual([{ teamId: 'f1', name: 'SV Eins 1.11 Senioren I-II gemischt 1' }]);
    expect(plan.neueTeams).toHaveLength(1);
    expect(plan.neueTeams[0].name).toBe('SV Eins 1.11 Senioren I-II gemischt 2');
    expect(plan.neueTeams[0].schuetzen.map(s => s.id).sort()).toEqual(['d', 'e', 'f']);
  });

  it('ohne neues Team in Verein+Disziplin bleibt die alte Mannschaft (nur Warnung)', () => {
    const plan = erstellePlan(eingabe({
      schuetzen: [schuetze('a'), schuetze('b')],
      meldungen: [meldung('a'), meldung('b')],
      bestehendeTeams: [{ id: 't1', name: 'alt', vereinId: 'v1', disziplinId: 'd-la', schuetzenIds: ['a', 'b', 'c'] }],
    }));
    expect(plan.neueTeams).toHaveLength(0);
    expect(plan.ersetzt).toEqual([]);
    expect(plan.warnungen.join(' ')).toContain('bleibt unverändert');
  });

  it('fehlender Schützen-Datensatz wird übersprungen, Disziplinfilter wirkt', () => {
    const plan = erstellePlan(eingabe({
      schuetzen: [],
      meldungen: [meldung('geist'), meldung('x', undefined, { disziplinId: 'd-bl' })],
      disziplinId: 'd-la',
    }));
    expect(plan.uebersprungen).toHaveLength(1);
    expect(plan.uebersprungen[0].schuetzeId).toBe('geist');
    expect(plan.uebersprungen[0].grund).toContain('nicht gefunden');
  });

  it('Datenlücke (keine Klasse ermittelbar) verhindert Ersetzen in dieser Verein+Disziplin', () => {
    const plan = erstellePlan(eingabe({
      schuetzen: ['a', 'b', 'c'].map(i => schuetze(i)).concat([schuetze('k', 'v1', { gender: 'unknown' })]),
      meldungen: ['a', 'b', 'c'].map(i => meldung(i)).concat([meldung('k', undefined, { altersklasse: null })]),
      bestehendeTeams: [{ id: 't1', name: 'alt', vereinId: 'v1', disziplinId: 'd-la', schuetzenIds: ['a'] }],
    }));
    expect(plan.neueTeams).toHaveLength(0);
    expect(plan.ersetzt).toEqual([]);
    expect(plan.uebersprungen[0].schuetzeId).toBe('k');
    expect(plan.warnungen.join(' ')).toContain('fehlen Daten');
  });

  it('Meldungen anderer Saisons werden ignoriert', () => {
    const plan = erstellePlan(eingabe({
      schuetzen: ['a', 'b', 'c'].map(i => schuetze(i)),
      meldungen: ['a', 'b', 'c'].map(i => meldung(i, undefined, { saisonId: 'andere' })),
    }));
    expect(plan.neueTeams).toHaveLength(0);
    expect(plan.ohneMannschaft).toHaveLength(0);
  });
});

describe('planSignatur', () => {
  const team = (ids: string[]) => ({ name: 'T', vereinId: 'v', vereinName: 'V', disziplinId: 'd', disziplinName: 'D', spoNummer: '1.11', gruppe: 'G', schuetzen: ids.map(id => ({ id, name: id, vm: null })) });
  it('gleiche Änderungen ergeben denselben Fingerabdruck, unabhängig von der Reihenfolge', () => {
    const a = planSignatur({ neueTeams: [team(['1', '2', '3'])], ersetzt: [{ teamId: 'x', name: 'x', schuetzen: [] }, { teamId: 'y', name: 'y', schuetzen: [] }] });
    const b = planSignatur({ neueTeams: [team(['1', '2', '3'])], ersetzt: [{ teamId: 'y', name: 'y', schuetzen: [] }, { teamId: 'x', name: 'x', schuetzen: [] }] });
    expect(a).toBe(b);
  });
  it('anderer Schütze oder anderes ersetztes Team ändert den Fingerabdruck', () => {
    const basis = planSignatur({ neueTeams: [team(['1', '2', '3'])], ersetzt: [] });
    expect(planSignatur({ neueTeams: [team(['1', '2', '4'])], ersetzt: [] })).not.toBe(basis);
    expect(planSignatur({ neueTeams: [team(['1', '2', '3'])], ersetzt: [{ teamId: 'x', name: 'x', schuetzen: [] }] })).not.toBe(basis);
  });
});
