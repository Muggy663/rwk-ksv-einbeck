import { describe, it, expect } from 'vitest';
import { sicherenRedirectPfad, loginUrlMitRueckkehr, bewussteAbmeldungMerken, warBewusstAbgemeldet, bewussteAbmeldungVergessen, rueckkehrAusUrl } from './login-redirect';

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

describe('bewusste Abmeldung', () => {
  const speicherMock = () => {
    const daten = new Map<string, string>();
    return { setItem: (k: string, v: string) => { daten.set(k, v); }, getItem: (k: string) => daten.get(k) ?? null, removeItem: (k: string) => { daten.delete(k); } };
  };
  it('ohne Markierung gilt die Rückkehr-Adresse', () => {
    const s = speicherMock();
    expect(rueckkehrAusUrl('?redirect=%2Fkm%2Fmannschaften', s)).toBe('/km/mannschaften');
  });
  it('nach bewusster Abmeldung wird die Rückkehr-Adresse ignoriert, bis jemand sich angemeldet hat', () => {
    const s = speicherMock();
    bewussteAbmeldungMerken(s);
    expect(warBewusstAbgemeldet(s)).toBe(true);
    expect(rueckkehrAusUrl('?redirect=%2Fkm%2Fmannschaften', s)).toBeNull();
    bewussteAbmeldungVergessen(s);
    expect(warBewusstAbgemeldet(s)).toBe(false);
    expect(rueckkehrAusUrl('?redirect=%2Fkm%2Fmannschaften', s)).toBe('/km/mannschaften');
  });
  it('fremde Adressen bleiben auch ohne Markierung verboten', () => {
    expect(rueckkehrAusUrl('?redirect=https%3A%2F%2Fboese.de', speicherMock())).toBeNull();
  });
  it('gesperrter Speicher führt nicht zu Fehlern', () => {
    const kaputt = { setItem: () => { throw new Error('gesperrt'); }, getItem: () => { throw new Error('gesperrt'); }, removeItem: () => { throw new Error('gesperrt'); } };
    expect(() => bewussteAbmeldungMerken(kaputt)).not.toThrow();
    expect(warBewusstAbgemeldet(kaputt)).toBe(false);
    expect(() => bewussteAbmeldungVergessen(kaputt)).not.toThrow();
  });
});
