// src/lib/km/mannschaft-plan.ts
// Reine Planung für das automatische Bilden der KM-Mannschaften (keine Datenbank, kein Zufall).
// Die Route lädt die Daten, ruft erstellePlan auf und schreibt (nur beim Anwenden) das Ergebnis.
// Vorschau und Anwenden liefern denselben Plan, weil alles deterministisch ist.
import { getShooterClubId, ermittleEinzelklasse, type KmAltersklasse } from '@/lib/utils/altersklassen';
import { ermittleRegelGruppe, type RegelErgebnis, kanonischerGruppenname } from './mannschaftsregeln';
import { MANNSCHAFT_MAX_SCHUETZEN } from './mannschaft-bearbeiten';

export interface PlanMeldung {
  id?: string;
  schuetzeId: string;
  disziplinId: string;
  saisonId?: string;
  altersklasse?: string | null;
  vmErgebnis?: { ringe?: number | string | null } | null;
}

export interface PlanSchuetze {
  id: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  birthYear?: number;
  gender?: string;
  clubId?: string;
  kmClubId?: string;
  sondergenehmigung?: boolean;
  [key: string]: unknown;
}

export interface PlanDisziplin {
  id: string;
  name?: string;
  spoNummer?: string;
  auflage?: boolean;
  [key: string]: unknown;
}

export interface PlanVerein {
  id: string;
  name?: string;
}

export interface PlanBestehendesTeam {
  id: string;
  name?: string;
  vereinId?: string;
  clubId?: string;
  disziplinId: string;
  schuetzenIds?: string[];
  wettkampfklassen?: string[];
  fixiert?: boolean;
}

export interface PlanEingabe {
  saisonId: string;
  saisonJahr: number;
  /** Nur diese Disziplin planen (optional). */
  disziplinId?: string;
  /** Erlaubte Vereine; null = alle (nur KM-Orga/Admin ohne Vereinsauswahl). */
  erlaubteVereine: string[] | null;
  meldungen: PlanMeldung[];
  schuetzen: PlanSchuetze[];
  disziplinen: PlanDisziplin[];
  vereine: PlanVerein[];
  altersklassen: KmAltersklasse[];
  /** Alle bestehenden Mannschaften dieser Saison. */
  bestehendeTeams: PlanBestehendesTeam[];
}

export interface PlanSchuetzeRef { id: string; name: string; vm: number | null }
export interface PlanNeuesTeam {
  name: string;
  vereinId: string;
  vereinName: string;
  disziplinId: string;
  disziplinName: string;
  spoNummer: string;
  gruppe: string;
  schuetzen: PlanSchuetzeRef[];
}
export interface PlanErsetzt { teamId: string; name: string; schuetzen: string[] }
export interface PlanFest { teamId: string; name: string }
export interface PlanOhneMannschaft {
  schuetzeId: string;
  name: string;
  vereinId: string;
  disziplinName: string;
  gruppe: string;
  grund: string;
}
export interface PlanUebersprungen { schuetzeId: string; name: string; grund: string }

export interface Plan {
  neueTeams: PlanNeuesTeam[];
  ersetzt: PlanErsetzt[];
  bleibenFest: PlanFest[];
  ohneMannschaft: PlanOhneMannschaft[];
  uebersprungen: PlanUebersprungen[];
  warnungen: string[];
  /** Fingerabdruck von neuen und ersetzten Teams: 'Übernehmen' gilt nur für genau diese Vorschau. */
  signatur: string;
}

// ---------------------------------------------------------------------------------------------
// Texte (auch von der Oberfläche benutzt, damit überall dieselben Gründe stehen)
// ---------------------------------------------------------------------------------------------

/** Grund, wenn die Regeln für diese Disziplin/Klasse keine Mannschaftsgruppe liefern; sonst null. */
export function grundFuerRegel(regel: RegelErgebnis): string | null {
  switch (regel.art) {
    case 'keineMannschaft': return 'Für diese Disziplin gibt es keine Mannschaftswertung.';
    case 'nichtErlaubt': return 'Für diese Altersklasse gibt es in dieser Disziplin keine Mannschaftsgruppe.';
    case 'keineRegel': return 'Für diese Disziplin sind keine Mannschaftsregeln hinterlegt.';
    default: return null;
  }
}

/** Grund, wenn in einer Gruppe weniger als ein volles Team zusammenkommt. */
export function grundGruppeZuKlein(gruppe: string, anzahl: number): string {
  const fehlt = MANNSCHAFT_MAX_SCHUETZEN - anzahl;
  const wer = anzahl === 1 ? 'ist nur 1 Schütze' : `sind nur ${anzahl} Schützen`;
  const was = fehlt === 1 ? 'fehlt 1' : `fehlen ${fehlt}`;
  return `In der Gruppe ${gruppe} ${wer} gemeldet, für ein ${MANNSCHAFT_MAX_SCHUETZEN}er-Team ${was}.`;
}

/** Grund für Schützen, die beim Aufteilen in 3er-Teams übrig bleiben. */
export function grundRestSchuetze(gruppe: string, anzahl: number): string {
  return `In der Gruppe ${gruppe} sind ${anzahl} Schützen gemeldet. Es werden Teams aus je ${MANNSCHAFT_MAX_SCHUETZEN} gebildet, dieser Schütze bleibt übrig.`;
}

const GRUND_LICHTGEWEHR = 'Lichtgewehr für 6 bis 11 Jahre: keine Mannschaftswertung.';

export function schuetzeName(s: { name?: string; firstName?: string; lastName?: string } | undefined | null, fallback = 'Unbekannt'): string {
  if (!s) return fallback;
  const voll = [s.firstName, s.lastName].filter(Boolean).join(' ').trim();
  return voll || (typeof s.name === 'string' && s.name.trim()) || fallback;
}

// ---------------------------------------------------------------------------------------------
// Reihenfolge
// ---------------------------------------------------------------------------------------------

/** Stabiler 32-Bit-Hash (FNV-1a). Gleiche Eingabe ergibt immer denselben Wert. */
export function stabilerHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function vmWert(m: PlanMeldung): number | null {
  const r = m.vmErgebnis?.ringe;
  if (r === null || r === undefined || r === '') return null;
  const n = typeof r === 'number' ? r : Number(String(r).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Sortiert Einträge: zuerst alle mit VM-Ergebnis (höchstes zuerst), danach alle ohne VM-Ergebnis
 * in einer stabilen Pseudo-Zufallsreihenfolge (Hash aus saisonId + schuetzeId, kein Math.random).
 */
export function sortiereNachVmDannHash<T extends { schuetzeId: string; vm: number | null }>(
  eintraege: T[],
  saisonId: string
): T[] {
  const hash = (e: T) => stabilerHash(`${saisonId}|${e.schuetzeId}`);
  return [...eintraege].sort((a, b) => {
    if (a.vm !== null && b.vm !== null && a.vm !== b.vm) return b.vm - a.vm;
    if ((a.vm !== null) !== (b.vm !== null)) return a.vm !== null ? -1 : 1;
    const d = hash(a) - hash(b);
    if (d !== 0) return d;
    return a.schuetzeId < b.schuetzeId ? -1 : a.schuetzeId > b.schuetzeId ? 1 : 0;
  });
}

// ---------------------------------------------------------------------------------------------
// Planung
// ---------------------------------------------------------------------------------------------

interface GruppenEintrag {
  schuetzeId: string;
  name: string;
  vm: number | null;
}

/** Stabiler Fingerabdruck der Änderungen eines Plans (neue Teams mit Schützen, ersetzte Teams). */
export function planSignatur(plan: Pick<Plan, 'neueTeams' | 'ersetzt'>): string {
  const neu = plan.neueTeams.map(n => `${n.vereinId}|${n.disziplinId}|${n.gruppe}|${n.name}|${n.schuetzen.map(s => s.id).join(',')}`).sort();
  const alt = plan.ersetzt.map(e => e.teamId).sort();
  return stabilerHash(`${neu.join(';')}#${alt.join(',')}`).toString(36);
}

export function erstellePlan(e: PlanEingabe): Plan {
  const erlaubt = (v: string | undefined): boolean =>
    !!v && (e.erlaubteVereine === null || e.erlaubteVereine.includes(v));
  const teamVerein = (t: PlanBestehendesTeam) => t.vereinId || t.clubId || '';
  const schuetzeById = new Map(e.schuetzen.map(s => [s.id, s]));
  const disziplinById = new Map(e.disziplinen.map(d => [d.id, d]));
  const vereinName = (id: string) => e.vereine.find(v => v.id === id)?.name || 'Unbekannt';

  const plan: Plan = { neueTeams: [], ersetzt: [], bleibenFest: [], ohneMannschaft: [], uebersprungen: [], warnungen: [], signatur: '' };

  // Feste Mannschaften: Schützen kommen nicht in den Pool, Namen sind belegt.
  const festeSchuetzen = new Set<string>();
  const festeNamen = new Set<string>();
  const festeJeVerDis = new Map<string, number>();
  for (const t of e.bestehendeTeams) {
    if (t.fixiert !== true) continue;
    if (typeof t.name === 'string') festeNamen.add(t.name);
    for (const sid of t.schuetzenIds || []) festeSchuetzen.add(`${t.disziplinId}_${sid}`);
    const vd = `${teamVerein(t)}__${t.disziplinId}`;
    festeJeVerDis.set(vd, (festeJeVerDis.get(vd) || 0) + (t.schuetzenIds || []).length);
    if (erlaubt(teamVerein(t)) && (!e.disziplinId || t.disziplinId === e.disziplinId)) {
      plan.bleibenFest.push({ teamId: t.id, name: t.name || t.id });
    }
  }

  const meldungen = e.meldungen.filter(
    m => (!m.saisonId || m.saisonId === e.saisonId) && (!e.disziplinId || m.disziplinId === e.disziplinId)
  );

  // Verein+Disziplin mit fehlenden Daten: dort wird nichts neu gebildet und nichts ersetzt.
  const datenLuecke = new Set<string>();
  const vereinDisziplinMitMeldung = new Set<string>();
  const gruppen = new Map<string, { vereinId: string; disziplin: PlanDisziplin; gruppe: string; eintraege: GruppenEintrag[] }>();
  const gesehen = new Set<string>();

  const ohne = (schuetze: PlanSchuetze, vereinId: string, disziplin: PlanDisziplin, gruppe: string, grund: string) => {
    plan.ohneMannschaft.push({
      schuetzeId: schuetze.id,
      name: schuetzeName(schuetze, schuetze.id),
      vereinId,
      disziplinName: disziplin.name || disziplin.id,
      gruppe,
      grund,
    });
  };

  for (const meldung of meldungen) {
    const key = `${meldung.disziplinId}_${meldung.schuetzeId}`;
    if (gesehen.has(key)) continue;
    gesehen.add(key);
    if (festeSchuetzen.has(key)) continue;

    const schuetze = schuetzeById.get(meldung.schuetzeId);
    const disziplin = disziplinById.get(meldung.disziplinId);
    if (!schuetze || !disziplin) {
      const v = schuetze ? getShooterClubId(schuetze) : undefined;
      if (schuetze) {
        // Verein bekannt: nur melden, wenn er erlaubt ist.
        if (!erlaubt(v)) continue;
        if (v) datenLuecke.add(`${v}__${meldung.disziplinId}`);
      } else if (e.erlaubteVereine !== null) {
        // Ohne Datensatz ist der Verein unbekannt: bei einem gewählten Verein nicht zuordenbar.
        continue;
      }
      plan.uebersprungen.push({
        schuetzeId: meldung.schuetzeId,
        name: schuetzeName(schuetze, meldung.schuetzeId),
        grund: !schuetze ? 'Schütze nicht gefunden (Datensatz fehlt).' : 'Disziplin nicht gefunden.',
      });
      continue;
    }

    const vereinId = getShooterClubId(schuetze);
    if (!vereinId) {
      if (e.erlaubteVereine === null) {
        plan.uebersprungen.push({ schuetzeId: schuetze.id, name: schuetzeName(schuetze, schuetze.id), grund: 'Dem Schützen ist kein Verein zugeordnet.' });
      }
      continue;
    }
    if (!erlaubt(vereinId)) continue;
    vereinDisziplinMitMeldung.add(`${vereinId}__${disziplin.id}`);

    const spoNummer = disziplin.spoNummer || '';
    const alter = e.saisonJahr - (Number(schuetze.birthYear) || 0);
    // Lichtgewehr (11.x) 6-11 Jahre: keine Mannschaftswertung
    if (spoNummer.startsWith('11.') && alter >= 6 && alter <= 11) {
      ohne(schuetze, vereinId, disziplin, '', GRUND_LICHTGEWEHR);
      continue;
    }

    // Altersklasse: wie auf der Seite zuerst die bei der Meldung gespeicherte, sonst berechnet.
    const altersklasse =
      (typeof meldung.altersklasse === 'string' && meldung.altersklasse) ||
      ermittleEinzelklasse({
        birthYear: schuetze.birthYear,
        gender: schuetze.gender,
        auflage: !!disziplin.auflage,
        spoNummer,
        saisonJahr: e.saisonJahr,
        altersklassen: e.altersklassen,
        altersgenehmigung: !!schuetze.sondergenehmigung,
      });
    if (!altersklasse) {
      datenLuecke.add(`${vereinId}__${disziplin.id}`);
      plan.uebersprungen.push({
        schuetzeId: schuetze.id,
        name: schuetzeName(schuetze, schuetze.id),
        grund: 'Keine startberechtigte Altersklasse (Geburtsjahr oder Geschlecht fehlen oder Altersklassen nicht hinterlegt).',
      });
      continue;
    }

    const regel = ermittleRegelGruppe(spoNummer, altersklasse);
    const regelGrund = grundFuerRegel(regel);
    if (regelGrund || regel.art !== 'gruppe') {
      ohne(schuetze, vereinId, disziplin, altersklasse, regelGrund || 'Keine Mannschaftsgruppe gefunden.');
      continue;
    }

    const gKey = `${vereinId}__${disziplin.id}__${regel.name}`;
    let g = gruppen.get(gKey);
    if (!g) {
      g = { vereinId, disziplin, gruppe: regel.name, eintraege: [] };
      gruppen.set(gKey, g);
    }
    g.eintraege.push({ schuetzeId: schuetze.id, name: schuetzeName(schuetze, schuetze.id), vm: vmWert(meldung) });
  }

  // Teams bilden (feste Reihenfolge der Gruppen für gleiche Ergebnisse)
  const vereinDisziplinMitNeuemTeam = new Set<string>();
  const gruppenSortiert = [...gruppen.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [, g] of gruppenSortiert) {
    const { vereinId, disziplin, gruppe } = g;
    const vd = `${vereinId}__${disziplin.id}`;
    if (datenLuecke.has(vd)) continue;
    const sortiert = sortiereNachVmDannHash(g.eintraege, e.saisonId);
    const n = sortiert.length;
    const festHinweis = (festeJeVerDis.get(vd) || 0) > 0 ? ' Schützen in festen Mannschaften sind nicht mitgezählt.' : '';
    const zeigeOhne = (s: GruppenEintrag, grund: string) => {
      plan.ohneMannschaft.push({
        schuetzeId: s.schuetzeId,
        name: s.name,
        vereinId,
        disziplinName: disziplin.name || disziplin.id,
        gruppe,
        grund,
      });
    };
    if (n < MANNSCHAFT_MAX_SCHUETZEN) {
      const grund = grundGruppeZuKlein(gruppe, n) + festHinweis;
      sortiert.forEach(s => zeigeOhne(s, grund));
      continue;
    }
    let teamNummer = 1;
    const volle = Math.floor(n / MANNSCHAFT_MAX_SCHUETZEN) * MANNSCHAFT_MAX_SCHUETZEN;
    for (let i = 0; i < volle; i += MANNSCHAFT_MAX_SCHUETZEN) {
      const mitglieder = sortiert.slice(i, i + MANNSCHAFT_MAX_SCHUETZEN);
      const basis = () => `${vereinName(vereinId)} ${disziplin.spoNummer || ''} ${gruppe} ${teamNummer}`.replace(/\s+/g, ' ');
      while (festeNamen.has(basis())) teamNummer++;
      plan.neueTeams.push({
        name: basis(),
        vereinId,
        vereinName: vereinName(vereinId),
        disziplinId: disziplin.id,
        disziplinName: disziplin.name || disziplin.id,
        spoNummer: disziplin.spoNummer || '',
        gruppe,
        schuetzen: mitglieder.map(m => ({ id: m.schuetzeId, name: m.name, vm: m.vm })),
      });
      teamNummer++;
      vereinDisziplinMitNeuemTeam.add(vd);
    }
    sortiert.slice(volle).forEach(s => zeigeOhne(s, grundRestSchuetze(gruppe, n) + festHinweis));
  }

  // Ersetzt werden nur nicht feste Mannschaften erlaubter Vereine in Verein+Disziplin mit neuem Team.
  const schuetzenNamen = (ids: string[] | undefined) =>
    (ids || []).map(id => schuetzeName(schuetzeById.get(id), `Unbekannt (ID ${id})`));
  for (const t of e.bestehendeTeams) {
    if (t.fixiert === true) continue;
    const v = teamVerein(t);
    if (!erlaubt(v)) continue;
    const vd = `${v}__${t.disziplinId}`;
    if (vereinDisziplinMitNeuemTeam.has(vd)) {
      plan.ersetzt.push({ teamId: t.id, name: t.name || t.id, schuetzen: schuetzenNamen(t.schuetzenIds) });
      // Wird ersetzt, obwohl für die Gruppe der Mannschaft kein neues Team entsteht? Dann hinweisen.
      const gruppeAlt = t.wettkampfklassen?.[0];
      if (gruppeAlt && !plan.neueTeams.some(n => `${n.vereinId}__${n.disziplinId}` === vd && n.gruppe === kanonischerGruppenname(gruppeAlt))) {
        plan.warnungen.push(`Die Mannschaft "${t.name || t.id}" wird ersetzt, obwohl für ihre Gruppe (${gruppeAlt}) keine neue Mannschaft entsteht. Bitte die Vorschau genau ansehen.`);
      }
    } else if (vereinDisziplinMitMeldung.has(vd) && !datenLuecke.has(vd)) {
      plan.warnungen.push(`Die Mannschaft "${t.name || t.id}" bleibt unverändert, weil in dieser Disziplin keine neue Mannschaft gebildet werden konnte.`);
    }
  }

  for (const vd of [...datenLuecke].sort()) {
    const [v, d] = vd.split('__');
    plan.warnungen.push(`Bei ${vereinName(v)} (${disziplinById.get(d)?.name || d}) fehlen Daten zu einzelnen Schützen. Dort wurde nichts verändert.`);
  }

  plan.signatur = planSignatur(plan);
  return plan;
}
