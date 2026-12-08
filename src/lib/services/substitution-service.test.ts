import { describe, it, expect, vi } from 'vitest';

// Firebase wird für die reinen Funktionen nicht gebraucht
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocsFromServer: vi.fn(),
}));

import { SubstitutionService, type SubstitutionDokument } from './substitution-service';
import type { ScoreEntry } from '@/types/rwk';

const dok = (id: string, data: Record<string, any>): SubstitutionDokument => ({
  id,
  data: { teamId: 'T', originalShooterName: 'x', ...data },
});

const score = (shooterId: string, durchgang: number): ScoreEntry =>
  ({ shooterId, teamId: 'T', durchgang, totalRinge: 100 } as ScoreEntry);

const zaehlendeRunden = (map: ReturnType<typeof SubstitutionService.baueSubstitutionsMap>, shooterId: string) =>
  SubstitutionService.filterScoresForTeamCalculation(
    [1, 2, 3, 4, 5].map(dg => score(shooterId, dg)), map, 'T'
  ).map(s => s.durchgang);

describe('SubstitutionService.baueSubstitutionsMap', () => {
  it('einfacher Ersatz: Original zählt vor fromRound, Ersatz ab fromRound', () => {
    const map = SubstitutionService.baueSubstitutionsMap([
      dok('1', { originalShooterId: 'A', replacementShooterId: 'B', fromRound: 3, type: 'new_shooter' }),
    ]);
    expect(zaehlendeRunden(map, 'A')).toEqual([1, 2]);
    expect(zaehlendeRunden(map, 'B')).toEqual([3, 4, 5]);
    expect(SubstitutionService.isReplacedShooter('T', 'A', map)).toBe(true);
  });

  it('Ersatz == Original mit Typ replaced_shooter (Umbau): Schütze zählt nur vor fromRound', () => {
    const map = SubstitutionService.baueSubstitutionsMap([
      dok('1', { originalShooterId: 'A', replacementShooterId: 'A', fromRound: 3, type: 'replaced_shooter' }),
    ]);
    expect(map.size).toBe(1);
    expect(map.get('T-A')?.type).toBe('replaced_shooter');
    expect(zaehlendeRunden(map, 'A')).toEqual([1, 2]);
  });

  it('Ersatz == Original mit Typ individual_to_team: alle Ergebnisse zählen, Schütze gilt nicht als ersetzt', () => {
    const map = SubstitutionService.baueSubstitutionsMap([
      dok('1', { originalShooterId: 'A', replacementShooterId: 'A', fromRound: 3, type: 'individual_to_team' }),
    ]);
    expect(zaehlendeRunden(map, 'A')).toEqual([1, 2, 3, 4, 5]);
    expect(SubstitutionService.isReplacedShooter('T', 'A', map)).toBe(false);
  });

  it('Ersatzkette A durch B (DG2), B durch C (DG4): B zählt nur DG2 und DG3', () => {
    const docs = [
      dok('b-c', { originalShooterId: 'B', replacementShooterId: 'C', fromRound: 4, type: 'new_shooter' }),
      dok('a-b', { originalShooterId: 'A', replacementShooterId: 'B', fromRound: 2, type: 'new_shooter' }),
    ];
    const map = SubstitutionService.baueSubstitutionsMap(docs);
    expect(zaehlendeRunden(map, 'A')).toEqual([1]);
    expect(zaehlendeRunden(map, 'B')).toEqual([2, 3]);
    expect(zaehlendeRunden(map, 'C')).toEqual([4, 5]);
  });

  it('Ergebnis hängt nicht von der Reihenfolge der Dokumente ab', () => {
    const a = dok('a-b', { originalShooterId: 'A', replacementShooterId: 'B', fromRound: 2, type: 'new_shooter' });
    const b = dok('b-c', { originalShooterId: 'B', replacementShooterId: 'C', fromRound: 4, type: 'new_shooter' });
    const m1 = SubstitutionService.baueSubstitutionsMap([a, b]);
    const m2 = SubstitutionService.baueSubstitutionsMap([b, a]);
    expect(Array.from(m1.entries())).toEqual(Array.from(m2.entries()));
  });

  it('Einzelwertung: ersetzte Schützen (auch B in der Kette) werden ausgeblendet', () => {
    const map = SubstitutionService.baueSubstitutionsMap([
      dok('a-b', { originalShooterId: 'A', replacementShooterId: 'B', fromRound: 2, type: 'new_shooter' }),
      dok('b-c', { originalShooterId: 'B', replacementShooterId: 'C', fromRound: 4, type: 'new_shooter' }),
    ]);
    const alle = ['A', 'B', 'C'].flatMap(id => [1, 2, 3, 4, 5].map(dg => score(id, dg)));
    const ergebnis = SubstitutionService.filterScoresForIndividualRanking(alle, map);
    expect(Array.from(new Set(ergebnis.map(s => s.shooterId)))).toEqual(['C']);
    expect(ergebnis.map(s => s.durchgang)).toEqual([4, 5]);
  });

  it('ungültige Dokumente werden übersprungen', () => {
    const map = SubstitutionService.baueSubstitutionsMap([
      dok('1', { originalShooterId: 'A', replacementShooterId: '', fromRound: 2 }),
    ]);
    expect(map.size).toBe(0);
  });
});
