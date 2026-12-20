import { describe, it, expect } from 'vitest';
import { neuHinzugefuegt, pruefeNeueSchuetzen, type PruefEingabe, type PruefSchuetze, type PruefMeldung } from './mannschaft-pruefung';

const S1 = 'Senioren I männl.';
const S2 = 'Senioren II weibl.';
const S4 = 'Senioren IV männl.';

function s(id: string, club = 'v1'): PruefSchuetze {
  return { id, name: `Schütze ${id}`, clubId: club };
}
function m(id: string, klasse: string | null = S1, disz = 'd1', saison = 's1'): PruefMeldung {
  return { schuetzeId: id, disziplinId: disz, saisonId: saison, altersklasse: klasse };
}
function basis(over: Partial<PruefEingabe> = {}): PruefEingabe {
  return {
    team: { id: 't1', vereinId: 'v1', disziplinId: 'd1', schuetzenIds: ['a', 'b'] },
    saisonId: 's1',
    neueIds: ['a', 'b', 'c'],
    istOrga: false,
    schuetzen: [s('c')],
    meldungen: [m('a'), m('b', S2), m('c', S1)],
    andereMannschaften: [],
    spoNummer: '1.11',
    ...over,
  };
}

describe('neuHinzugefuegt', () => {
  it('liefert nur neue IDs', () => {
    expect(neuHinzugefuegt(['a', 'b'], ['a', 'b', 'c'])).toEqual(['c']);
    expect(neuHinzugefuegt(['a', 'b'], ['b'])).toEqual([]);
    expect(neuHinzugefuegt([], ['a', 'a'])).toEqual(['a', 'a']);
    expect(neuHinzugefuegt(['a'], ['a', 'a'])).toEqual(['a']);
  });
});

describe('pruefeNeueSchuetzen', () => {
  it('gültiger Schütze: keine Fehler, keine Warnungen', () => {
    expect(pruefeNeueSchuetzen(basis())).toEqual({ fehler: [], warnungen: [] });
  });

  it('Entfernen ist immer erlaubt, auch bei kaputtem Team', () => {
    const r = pruefeNeueSchuetzen(basis({
      team: { id: 't1', vereinId: 'v1', disziplinId: 'd1', schuetzenIds: ['geist', 'x', 'y', 'z'] },
      neueIds: ['geist', 'x', 'y'],
      schuetzen: [],
      meldungen: [],
    }));
    expect(r).toEqual({ fehler: [], warnungen: [] });
  });

  it('mehr als 3 Schützen sind ein Fehler', () => {
    const r = pruefeNeueSchuetzen(basis({
      team: { id: 't1', vereinId: 'v1', disziplinId: 'd1', schuetzenIds: ['a', 'b', 'x'] },
      neueIds: ['a', 'b', 'x', 'c'],
      meldungen: [m('a'), m('b'), m('x'), m('c')],
    }));
    expect(r.fehler.join(' ')).toContain('höchstens 3 Schützen');
  });

  it('doppelte IDs sind ein Fehler', () => {
    const r = pruefeNeueSchuetzen(basis({ neueIds: ['a', 'c', 'c'] }));
    expect(r.fehler.join(' ')).toContain('nur einmal');
  });

  it('unbekannter Schütze', () => {
    const r = pruefeNeueSchuetzen(basis({ schuetzen: [] }));
    expect(r.fehler).toContain('Schütze nicht gefunden (ID c).');
  });

  it('anderer Verein', () => {
    const r = pruefeNeueSchuetzen(basis({ schuetzen: [s('c', 'v2')] }));
    expect(r.fehler.join(' ')).toContain('Schütze c gehört nicht zum Verein');
  });

  it('Verein über kmClubId wird erkannt', () => {
    const r = pruefeNeueSchuetzen(basis({ schuetzen: [{ id: 'c', name: 'Schütze c', kmClubId: 'v1' }] }));
    expect(r.fehler).toEqual([]);
  });

  it('keine Meldung für diese Disziplin', () => {
    const r = pruefeNeueSchuetzen(basis({ meldungen: [m('a'), m('b'), m('c', S1, 'andere-disziplin')] }));
    expect(r.fehler.join(' ')).toContain('Schütze c ist für diese Disziplin in dieser Saison nicht gemeldet');
  });

  it('Meldung aus anderer Saison zählt nicht', () => {
    const r = pruefeNeueSchuetzen(basis({ meldungen: [m('a'), m('b'), m('c', S1, 'd1', 's0')] }));
    expect(r.fehler.join(' ')).toContain('nicht gemeldet');
  });

  it('schon in anderer Mannschaft derselben Disziplin', () => {
    const r = pruefeNeueSchuetzen(basis({
      andereMannschaften: [{ id: 't2', name: 'Team Zwei', disziplinId: 'd1', schuetzenIds: ['c'] }],
    }));
    expect(r.fehler.join(' ')).toContain('Schütze c ist schon in der Mannschaft "Team Zwei"');
  });

  it('andere Mannschaft in anderer Disziplin oder dieselbe Mannschaft stört nicht', () => {
    const r = pruefeNeueSchuetzen(basis({
      andereMannschaften: [
        { id: 't2', name: 'Team Zwei', disziplinId: 'd2', schuetzenIds: ['c'] },
        { id: 't1', name: 'Selbst', disziplinId: 'd1', schuetzenIds: ['c'] },
      ],
    }));
    expect(r.fehler).toEqual([]);
  });

  it('falsche Gruppe: Sportleiter bekommt Fehler mit Namen', () => {
    const r = pruefeNeueSchuetzen(basis({ meldungen: [m('a'), m('b', S2), m('c', S4)] }));
    expect(r.fehler.join(' ')).toContain('Schütze c (Senioren IV männl.) passt nach den Mannschaftsregeln nicht');
    expect(r.warnungen).toEqual([]);
  });

  it('falsche Gruppe: Orga bekommt nur eine Warnung', () => {
    const r = pruefeNeueSchuetzen(basis({ istOrga: true, meldungen: [m('a'), m('b', S2), m('c', S4)] }));
    expect(r.fehler).toEqual([]);
    expect(r.warnungen.join(' ')).toContain('Schütze c');
  });

  it('andere Verstöße sind auch für die Orga ein Fehler', () => {
    const r = pruefeNeueSchuetzen(basis({ istOrga: true, schuetzen: [s('c', 'v2')] }));
    expect(r.fehler.join(' ')).toContain('gehört nicht zum Verein');
    const r2 = pruefeNeueSchuetzen(basis({ istOrga: true, meldungen: [m('a'), m('b')] }));
    expect(r2.fehler.join(' ')).toContain('nicht gemeldet');
  });

  it('fehlende Altersklasse in der Meldung blockiert nicht', () => {
    const r = pruefeNeueSchuetzen(basis({ meldungen: [m('a'), m('b', S2), m('c', null)] }));
    expect(r.fehler).toEqual([]);
  });

  it('leeres Team: erster Schütze passt immer', () => {
    const r = pruefeNeueSchuetzen(basis({
      team: { vereinId: 'v1', disziplinId: 'd1', schuetzenIds: [] },
      neueIds: ['c'],
    }));
    expect(r).toEqual({ fehler: [], warnungen: [] });
  });

  it('mehrere Verstöße werden alle genannt', () => {
    const r = pruefeNeueSchuetzen(basis({
      team: { vereinId: 'v1', disziplinId: 'd1', schuetzenIds: [] },
      neueIds: ['c', 'd'],
      schuetzen: [s('c', 'v2'), s('d')],
      meldungen: [m('c')],
    }));
    expect(r.fehler.length).toBeGreaterThanOrEqual(2);
  });
});
