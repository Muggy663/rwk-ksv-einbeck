import { describe, it, expect } from 'vitest';
import { isAllowedVerificationLink } from '../verification-link';

describe('isAllowedVerificationLink', () => {
  it('erlaubt eigene und Firebase-Domains', () => {
    expect(isAllowedVerificationLink('https://rwk-einbeck.de/verify?x=1')).toBe(true);
    expect(isAllowedVerificationLink('https://www.rwk-einbeck.de/a')).toBe(true);
    expect(isAllowedVerificationLink('https://proj.firebaseapp.com/__/auth/action')).toBe(true);
    expect(isAllowedVerificationLink('https://proj.web.app/x')).toBe(true);
    expect(isAllowedVerificationLink('http://localhost:3000/x')).toBe(true);
  });
  it('lehnt fremde und getarnte Hosts ab', () => {
    expect(isAllowedVerificationLink('https://evil.com/x')).toBe(false);
    expect(isAllowedVerificationLink('https://rwk-einbeck.de.evil.com/x')).toBe(false);
    expect(isAllowedVerificationLink('https://evilfirebaseapp.com/x')).toBe(false);
    expect(isAllowedVerificationLink('https://rwk-einbeck.de@evil.com/x')).toBe(false);
    expect(isAllowedVerificationLink('http://rwk-einbeck.de/x')).toBe(false);
    expect(isAllowedVerificationLink('javascript:alert(1)')).toBe(false);
    expect(isAllowedVerificationLink('')).toBe(false);
  });
});
