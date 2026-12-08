import { describe, it, expect } from 'vitest';
import { bildeMeldungDokumentId } from './meldung-id';

describe('bildeMeldungDokumentId', () => {
  it('verbindet Schütze, Disziplin und Saison', () => {
    expect(bildeMeldungDokumentId('s1', 'd1', 'sa1')).toBe('s1__d1__sa1');
  });
  it('ist deterministisch', () => {
    expect(bildeMeldungDokumentId('a', 'b', 'c')).toBe(bildeMeldungDokumentId('a', 'b', 'c'));
  });
  it('ersetzt Schrägstriche', () => {
    expect(bildeMeldungDokumentId('a/b', 'c', 'd')).toBe('a_b__c__d');
  });
  it('wirft bei fehlenden Teilen', () => {
    expect(() => bildeMeldungDokumentId('', 'c', 'd')).toThrow();
  });
});
