import { describe, it, expect } from 'vitest';
import { sicherenRedirectPfad, loginUrlMitRueckkehr } from './login-redirect';

describe('sicherenRedirectPfad', () => {
  it('erlaubt interne Pfade, auch mit Query', () => {
    expect(sicherenRedirectPfad('/km/meldungen')).toBe('/km/meldungen');
    expect(sicherenRedirectPfad('/km/meldungen?saison=abc')).toBe('/km/meldungen?saison=abc');
  });
  it('lehnt fremde und gefährliche Ziele ab', () => {
    expect(sicherenRedirectPfad('https://evil.example')).toBeNull();
    expect(sicherenRedirectPfad('//evil.example')).toBeNull();
    expect(sicherenRedirectPfad('/\\evil.example')).toBeNull();
    expect(sicherenRedirectPfad('javascript:alert(1)')).toBeNull();
    expect(sicherenRedirectPfad('km/meldungen')).toBeNull();
    expect(sicherenRedirectPfad('')).toBeNull();
    expect(sicherenRedirectPfad(null)).toBeNull();
  });
  it('verhindert eine Schleife auf die Login-Seite', () => {
    expect(sicherenRedirectPfad('/login')).toBeNull();
    expect(sicherenRedirectPfad('/login?redirect=/km')).toBeNull();
  });
});

describe('loginUrlMitRueckkehr', () => {
  it('kodiert den Zielpfad', () => {
    expect(loginUrlMitRueckkehr('/km/meldungen')).toBe('/login?redirect=%2Fkm%2Fmeldungen');
  });
  it('fällt bei ungültigem Ziel auf /login zurück', () => {
    expect(loginUrlMitRueckkehr('https://evil.example')).toBe('/login');
  });
});
