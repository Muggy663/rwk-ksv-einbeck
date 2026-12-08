import { describe, it, expect } from 'vitest';
import { ermittleTeamBereinigung } from './shooter-delete-plan';

describe('ermittleTeamBereinigung', () => {
  it('führt shooter.teamIds und Team.shooterIds zusammen', () => {
    const res = ermittleTeamBereinigung(
      ['s1', 's2'],
      [{ id: 's1', teamIds: ['t1'] }, { id: 's2', teamIds: [] }, { id: 's3', teamIds: ['t9'] }],
      [{ id: 't1', shooterIds: ['s1', 's3'] }, { id: 't2', shooterIds: ['s2'] }]
    );
    expect(Object.fromEntries(res)).toEqual({ t1: ['s1'], t2: ['s2'] });
  });

  it('ignoriert ungültige Team-IDs', () => {
    const res = ermittleTeamBereinigung(['s1'], [{ id: 's1', teamIds: ['', '  '] }], []);
    expect(res.size).toBe(0);
  });
});
