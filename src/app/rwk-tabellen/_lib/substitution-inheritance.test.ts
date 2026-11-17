import { describe, it, expect } from 'vitest';
import { applySubstitutionInheritance, type InheritanceSubstitution, type InheritanceScore } from './substitution-inheritance';
import type { IndividualShooterDisplayData } from '@/types/rwk';

const NUM_ROUNDS = 5;

const leereErgebnisse = () => {
  const r: Record<string, number | null> = {};
  for (let i = 1; i <= NUM_ROUNDS; i++) r[`dg${i}`] = null;
  return r;
};

const schuetze = (id: string, name: string, eigene: Record<number, number> = {}): IndividualShooterDisplayData => {
  const results = leereErgebnisse();
  Object.entries(eigene).forEach(([dg, v]) => { results[`dg${dg}`] = v; });
  return {
    shooterId: id, shooterName: name, shooterGender: 'female', teamName: 'Team II',
    results, totalScore: 0, averageScore: null, roundsShot: 0,
  };
};

const sub = (fromRound: number): InheritanceSubstitution => ({
  teamId: 'T', originalShooterId: 'inge', replacementShooterId: 'heike',
  originalShooterName: 'Inge Oppermann', fromRound,
});

const score = (shooterId: string, durchgang: number, totalRinge: number, extra: Partial<InheritanceScore> = {}): InheritanceScore =>
  ({ shooterId, teamId: 'T', durchgang, totalRinge, ...extra });

describe('applySubstitutionInheritance', () => {
  it('Ersatzschütze übernimmt die Durchgänge vor dem Wechsel (Fall Inge -> Heike)', () => {
    const heike = schuetze('heike', 'Heike Zepp');
    const map = new Map([['heike', heike]]);
    applySubstitutionInheritance(map, [sub(2)], [score('inge', 1, 282)], NUM_ROUNDS);
    expect(heike.results.dg1).toBe(282);
    expect(heike.individualResults?.dg1).toBe(282);
    expect(heike.inheritedRounds).toEqual([1]);
    expect(heike.inheritedFromName).toBe('Inge Oppermann');
  });

  it('übernimmt nur Durchgänge VOR dem Wechsel, nicht ab fromRound', () => {
    const heike = schuetze('heike', 'Heike Zepp');
    const map = new Map([['heike', heike]]);
    applySubstitutionInheritance(map, [sub(2)], [score('inge', 1, 282), score('inge', 2, 270)], NUM_ROUNDS);
    expect(heike.results.dg2).toBeNull();
    expect(heike.inheritedRounds).toEqual([1]);
  });

  it('eigenes Ergebnis des Ersatzschützen hat Vorrang und wird nicht überschrieben', () => {
    const heike = schuetze('heike', 'Heike Zepp', { 1: 250 });
    heike.individualResults = { ...heike.results };
    const map = new Map([['heike', heike]]);
    applySubstitutionInheritance(map, [sub(2)], [score('inge', 1, 282)], NUM_ROUNDS);
    expect(heike.results.dg1).toBe(250);
    expect(heike.inheritedRounds).toBeUndefined();
  });

  it('Ergebnisse anderer Mannschaften oder anderer Schützen werden nicht übernommen', () => {
    const heike = schuetze('heike', 'Heike Zepp');
    const map = new Map([['heike', heike]]);
    applySubstitutionInheritance(
      map, [sub(2)],
      [score('inge', 1, 282, { teamId: 'ANDERES-TEAM' }), score('andere', 1, 290)],
      NUM_ROUNDS
    );
    expect(heike.results.dg1).toBeNull();
    expect(heike.inheritedRounds).toBeUndefined();
  });

  it('Substitutions-Kopien werden ignoriert (kein doppeltes Zählen)', () => {
    const heike = schuetze('heike', 'Heike Zepp');
    const map = new Map([['heike', heike]]);
    applySubstitutionInheritance(map, [sub(2)], [score('inge', 1, 282, { isSubstitutionCopy: true })], NUM_ROUNDS);
    expect(heike.results.dg1).toBeNull();
  });

  it('eine als Kopie vorhandene (nicht zählende) Zeile des Ersatzschützen wird durch die Übernahme zählbar', () => {
    const heike = schuetze('heike', 'Heike Zepp', { 1: 282 });
    heike.individualResults = { ...leereErgebnisse() }; // Kopie zählt nicht
    const map = new Map([['heike', heike]]);
    applySubstitutionInheritance(map, [sub(2)], [score('inge', 1, 282)], NUM_ROUNDS);
    expect(heike.individualResults?.dg1).toBe(282);
    expect(heike.inheritedRounds).toEqual([1]);
  });

  it('mehrere Vor-Durchgänge werden übernommen und sortiert gemeldet', () => {
    const heike = schuetze('heike', 'Heike Zepp');
    const map = new Map([['heike', heike]]);
    applySubstitutionInheritance(map, [sub(4)], [score('inge', 3, 279), score('inge', 1, 282), score('inge', 2, 281)], NUM_ROUNDS);
    expect(heike.inheritedRounds).toEqual([1, 2, 3]);
    expect(heike.results.dg3).toBe(279);
  });

  it('unbekannter Ersatzschütze oder unvollständige Ersetzung verursacht keinen Fehler', () => {
    const map = new Map<string, IndividualShooterDisplayData>();
    expect(() => applySubstitutionInheritance(map, [sub(2)], [score('inge', 1, 282)], NUM_ROUNDS)).not.toThrow();
    const heike = schuetze('heike', 'Heike Zepp');
    map.set('heike', heike);
    applySubstitutionInheritance(map, [{ ...sub(2), replacementShooterId: '' }], [score('inge', 1, 282)], NUM_ROUNDS);
    expect(heike.results.dg1).toBeNull();
  });

  it('Durchgänge über der Rundenzahl werden ignoriert', () => {
    const heike = schuetze('heike', 'Heike Zepp');
    const map = new Map([['heike', heike]]);
    applySubstitutionInheritance(map, [sub(9)], [score('inge', 7, 280)], NUM_ROUNDS);
    expect(heike.inheritedRounds).toBeUndefined();
  });
});
