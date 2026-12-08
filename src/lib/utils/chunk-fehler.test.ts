import { describe, it, expect } from 'vitest';
import { istChunkFehler } from './chunk-fehler';

describe('istChunkFehler', () => {
  it('erkennt typische Meldungen nach einem Update', () => {
    expect(istChunkFehler({ name: 'ChunkLoadError', message: 'x' })).toBe(true);
    expect(istChunkFehler(new Error('Loading chunk 123 failed.'))).toBe(true);
    expect(istChunkFehler(new Error('Loading CSS chunk app-layout failed'))).toBe(true);
    expect(istChunkFehler(new Error('Failed to fetch dynamically imported module: https://x/y.js'))).toBe(true);
    expect(istChunkFehler(new TypeError('Importing a module script failed.'))).toBe(true);
  });
  it('ignoriert andere Fehler', () => {
    expect(istChunkFehler(new Error('permission-denied'))).toBe(false);
    expect(istChunkFehler(null)).toBe(false);
  });
});
