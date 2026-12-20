// KM-Altersklassen für die Mitgliederliste (reine Funktionen, ohne Datenzugriff).
// Die KM-Altersklassen stammen aus km_altersklassen und werden mit ermittleEinzelklasse berechnet.
import { ermittleEinzelklasse, type KmAltersklasse } from '@/lib/utils/altersklassen';

/** Typische Disziplin-Kennungen: 1.10 = Freihand, 1.11 = Auflage. */
export const SPO_FREIHAND = '1.10';
export const SPO_AUFLAGE = '1.11';

/** Jahr der aktiven KM-Saison (bei mehreren aktiven das größte). null = keine aktive Saison. */
export function aktivesSaisonJahr(saisons: Array<{ status?: unknown; jahr?: unknown }> | null | undefined): number | null {
  if (!Array.isArray(saisons)) return null;
  let max: number | null = null;
  for (const s of saisons) {
    if (String(s?.status ?? '').toLowerCase() !== 'aktiv') continue;
    const j = Number(s?.jahr);
    if (!Number.isInteger(j) || j <= 0) continue;
    if (max === null || j > max) max = j;
  }
  return max;
}

export interface MitgliedFuerAltersklasse {
  birthYear?: number | null;
  gender?: string | null;
  sondergenehmigung?: unknown;
}

export interface KmAltersklassenAnzeige {
  freihand: string;
  auflage: string;
}

/** Klasse für Freihand und Auflage. "—" bei fehlenden Angaben bzw. ohne passende Klasse. */
export function berechneKmAltersklassen(
  m: MitgliedFuerAltersklasse,
  altersklassen: KmAltersklasse[],
  saisonJahr: number
): KmAltersklassenAnzeige {
  if (!m.birthYear || !m.gender || m.gender === 'unknown') return { freihand: '—', auflage: '—' };
  const basis = {
    birthYear: m.birthYear,
    gender: m.gender,
    saisonJahr,
    altersklassen,
    altersgenehmigung: !!m.sondergenehmigung,
  };
  return {
    freihand: ermittleEinzelklasse({ ...basis, auflage: false, spoNummer: SPO_FREIHAND }) ?? '—',
    auflage: ermittleEinzelklasse({ ...basis, auflage: true, spoNummer: SPO_AUFLAGE }) ?? '—',
  };
}
