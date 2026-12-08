import { describe, it, expect } from 'vitest';
import { analysiereTeams, pruefeSchuetzenPlausibilitaet } from './team-cleanup-analysis';
import { inBloecke } from './batch-chunks';

const schuetzen = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `S ${i}` }));

describe('analysiereTeams', () => {
  it('findet nur Teams mit ungültigen IDs', () => {
    const res = analysiereTeams(
      [{ id: 't1', shooterIds: ['s1', 'x'] }, { id: 't2', shooterIds: ['s2'] }],
      schuetzen(30)
    );
    expect(res).toHaveLength(1);
    expect(res[0].invalidShooterIds).toEqual(['x']);
    expect(res[0].validShooters).toBe(1);
  });
});

describe('pruefeSchuetzenPlausibilitaet', () => {
  it('bricht bei zu wenigen Schützen ab', () => {
    expect(pruefeSchuetzenPlausibilitaet([], schuetzen(3))).toMatch(/nur 3/);
  });
  it('bricht ab, wenn über die Hälfte der IDs fehlt', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `fremd${i}`);
    expect(pruefeSchuetzenPlausibilitaet([{ id: 't', shooterIds: ids }], schuetzen(30))).toMatch(/unplausibel/);
  });
  it('akzeptiert plausible Daten', () => {
    expect(pruefeSchuetzenPlausibilitaet([{ id: 't', shooterIds: ['s1', 'x'] }], schuetzen(30))).toBeNull();
  });
});

describe('inBloecke', () => {
  it('teilt in Blöcke zu höchstens 400', () => {
    const bloecke = inBloecke(Array.from({ length: 850 }, (_, i) => i));
    expect(bloecke.map(b => b.length)).toEqual([400, 400, 50]);
  });
  it('leer ergibt keine Blöcke', () => {
    expect(inBloecke([])).toEqual([]);
  });
});
