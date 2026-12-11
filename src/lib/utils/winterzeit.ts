// Winterzauber: schaltet sich nach dem Datum (deutsche Zeit) selbst ein und aus.
// 1.12.–23.12. Advent, 24.–26.12. Weihnachten, 27.–31.12. Silvester, 1.–6.1. Neujahr, sonst aus.

export type WinterPhase = 'advent' | 'weihnachten' | 'silvester' | 'neujahr';

export const WINTER_PHASEN: WinterPhase[] = ['advent', 'weihnachten', 'silvester', 'neujahr'];

export interface Kalendertag {
  jahr: number;
  monat: number; // 1-12
  tag: number;
}

/** Heutiges Datum in Deutschland (unabhängig von der Zeitzone des Geräts). */
export function tagInDeutschland(jetzt: Date = new Date()): Kalendertag {
  const teile = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(jetzt);
  const wert = (typ: string) => Number(teile.find(t => t.type === typ)?.value);
  return { jahr: wert('year'), monat: wert('month'), tag: wert('day') };
}

export function winterPhase(t: Kalendertag): WinterPhase | null {
  if (t.monat === 12) {
    if (t.tag <= 23) return 'advent';
    if (t.tag <= 26) return 'weihnachten';
    return 'silvester';
  }
  if (t.monat === 1 && t.tag <= 6) return 'neujahr';
  return null;
}

function tageZwischen(von: Kalendertag, bis: Kalendertag): number {
  const a = Date.UTC(von.jahr, von.monat - 1, von.tag);
  const b = Date.UTC(bis.jahr, bis.monat - 1, bis.tag);
  return Math.round((b - a) / 86_400_000);
}

export function tageBisHeiligabend(t: Kalendertag): number {
  return tageZwischen(t, { jahr: t.jahr, monat: 12, tag: 24 });
}

export function tageBisNeujahr(t: Kalendertag): number {
  return tageZwischen(t, { jahr: t.jahr + 1, monat: 1, tag: 1 });
}

/** Das Jahr, das gefeiert bzw. begrüßt wird (Silvester 2026 -> 2027, Neujahr 2027 -> 2027). */
export function neuesJahr(t: Kalendertag): number {
  return t.monat === 1 ? t.jahr : t.jahr + 1;
}

export interface WinterGruss {
  titel: string;
  text: string;
  hinweis: string | null;
}

export function winterGruss(phase: WinterPhase, t: Kalendertag): WinterGruss {
  const neu = neuesJahr(t);
  switch (phase) {
    case 'advent': {
      const n = tageBisHeiligabend(t);
      return {
        titel: '🎄 Eine schöne Adventszeit!',
        text: 'Der KSV Einbeck wünscht allen Schützinnen und Schützen eine besinnliche Vorweihnachtszeit – mit ruhiger Hand, warmem Glühwein und ganz vielen Zehnen.',
        hinweis: n === 1 ? '⭐ Morgen ist Heiligabend!' : `⭐ Noch ${n} Tage bis Heiligabend`,
      };
    }
    case 'weihnachten':
      return {
        titel: t.tag === 24 ? '🎅 Frohe Weihnachten – heute ist Heiligabend!' : '🎅 Frohe Weihnachten!',
        text: 'Wir wünschen euch und euren Familien ein frohes Fest, besinnliche Feiertage und viele schöne Stunden – ganz ohne Ringe zählen. Außer beim Plätzchenbacken.',
        hinweis: '🎁 Ho ho ho – und ein Gut Schuss vom Weihnachtsmann!',
      };
    case 'silvester': {
      const n = tageBisNeujahr(t);
      return {
        titel: `🎆 Guten Rutsch ins Jahr ${neu}!`,
        text: `Danke für ein tolles Schützenjahr ${neu - 1}! Kommt gut, gesund und mit allen zehn Fingern ins neue Jahr – wir sehen uns am Stand.`,
        hinweis: n === 1 ? '🥂 Heute ist Silvester!' : `🎇 Noch ${n} Tage bis ${neu}`,
      };
    }
    case 'neujahr':
      return {
        titel: `🥂 Frohes neues Jahr ${neu}!`,
        text: `Gesundheit, Glück und immer eine ruhige Zehn – auf ein sportlich erfolgreiches ${neu}!`,
        hinweis: '🍀 Viel Glück für die Rückrunde!',
      };
  }
}

/** Vorschau-Schalter für Tests: ?winter=advent|weihnachten|silvester|neujahr|aus */
export function phaseAusVorschau(wert: string | null | undefined): WinterPhase | 'aus' | null {
  if (!wert) return null;
  if (wert === 'aus') return 'aus';
  return (WINTER_PHASEN as string[]).includes(wert) ? (wert as WinterPhase) : null;
}
