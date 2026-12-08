import { describe, it, expect, beforeAll } from 'vitest';
import { createFileLink, verifyFileLink } from '../file-link';

beforeAll(() => {
  process.env.FILE_LINK_SECRET = 'test-secret';
});

describe('file-link', () => {
  it('akzeptiert gültige Signatur', () => {
    const now = 1_700_000_000_000;
    const { exp, sig } = createFileLink('abc', 300, now);
    expect(verifyFileLink('abc', exp, sig, now + 1000)).toBe(true);
  });
  it('lehnt abgelaufene, fremde und manipulierte Links ab', () => {
    const now = 1_700_000_000_000;
    const { exp, sig } = createFileLink('abc', 300, now);
    expect(verifyFileLink('abc', exp, sig, now + 301_000)).toBe(false);
    expect(verifyFileLink('other', exp, sig, now)).toBe(false);
    expect(verifyFileLink('abc', exp + 1000, sig, now)).toBe(false);
    expect(verifyFileLink('abc', exp, 'zz', now)).toBe(false);
    expect(verifyFileLink('abc', undefined, undefined, now)).toBe(false);
  });
});
