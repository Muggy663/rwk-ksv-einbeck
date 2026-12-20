// src/lib/km/altersklasse-aktualisieren.ts
// Berechnet die gespeicherte Altersklasse aller Meldungen eines Schützen in AKTIVEN Saisons neu
// (nach Änderung von Geburtsjahr/Geschlecht) und meldet, welche Mannschaften dadurch ihre Gruppe wechseln.
// Die reine Berechnung steht in altersklasse-berechnen.ts (testbar ohne Datenbank).
// Fehler werden geloggt und nicht nach außen geworfen, damit das Speichern eines Mitglieds nie daran scheitert.
import { adminDb } from '@/lib/firebase/admin';
import { logError } from '@/lib/utils/secure-logger';
import type { KmAltersklasse } from '@/lib/utils/altersklassen';
import { istSaisonAktiv, meldungenCollectionFuerSaison, type KmSaison } from './saison';
import {
  berechneMeldungsKlasse,
  klassenAenderungen,
  passtKlasseZuMitgliedern,
  type KlasseSchuetze,
} from './altersklasse-berechnen';

export interface AltersklasseAktualisiert {
  /** Anzahl Meldungen, deren gespeicherte Klasse geändert wurde */
  geaendert: number;
  /** Mannschaften, in denen der Schütze steht und deren Gruppe nach der Änderung nicht mehr passt */
  teamsBetroffen: Array<{ teamId: string; name: string }>;
}

async function ladeSchuetze(schuetzeId: string): Promise<KlasseSchuetze | null> {
  for (const col of ['shooters', 'km_shooters']) {
    const snap = await adminDb.collection(col).doc(schuetzeId).get();
    if (snap.exists) return snap.data() as KlasseSchuetze;
  }
  return null;
}

export async function aktualisiereAltersklassenFuerSchuetze(schuetzeId: string): Promise<AltersklasseAktualisiert> {
  const ergebnis: AltersklasseAktualisiert = { geaendert: 0, teamsBetroffen: [] };
  if (!schuetzeId || typeof schuetzeId !== 'string') return ergebnis;
  try {
    const schuetze = await ladeSchuetze(schuetzeId);
    if (!schuetze) return ergebnis;

    const [saisonsSnap, klassenSnap] = await Promise.all([
      adminDb.collection('km_saisons').get(),
      adminDb.collection('km_altersklassen').get(),
    ]);
    const altersklassen = klassenSnap.docs.map((d) => d.data()) as KmAltersklasse[];
    const disziplinCache = new Map<string, { auflage?: boolean; spoNummer?: string } | null>();
    const ladeDisziplin = async (id: string) => {
      if (!disziplinCache.has(id)) {
        const s = await adminDb.collection('km_disziplinen').doc(id).get();
        disziplinCache.set(id, s.exists ? (s.data() as any) : null);
      }
      return disziplinCache.get(id) ?? null;
    };

    for (const saisonDoc of saisonsSnap.docs) {
      const saison = saisonDoc.data() as KmSaison;
      if (!istSaisonAktiv(saison)) continue;
      const collection = meldungenCollectionFuerSaison(saison);
      if (!collection) continue;

      // Meldungen des Schützen in dieser Saison
      const meldungenSnap = await adminDb
        .collection(collection)
        .where('schuetzeId', '==', schuetzeId)
        .where('saisonId', '==', saisonDoc.id)
        .get();
      const meldungen = meldungenSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));

      // Neue Klassen berechnen und abweichende speichern
      const neueKlassen: Record<string, string | null> = {};
      for (const m of meldungen) {
        const disziplin = m.disziplinId ? await ladeDisziplin(String(m.disziplinId)) : null;
        neueKlassen[m.id] = berechneMeldungsKlasse({ schuetze, disziplin, saisonJahr: saison.jahr, altersklassen });
      }
      const aenderungen = klassenAenderungen(meldungen, neueKlassen);
      if (aenderungen.length > 0) {
        const batch = adminDb.batch();
        for (const a of aenderungen) {
          batch.update(adminDb.collection(collection).doc(a.id), { altersklasse: a.neu, updatedAt: new Date() });
        }
        await batch.commit();
        ergebnis.geaendert += aenderungen.length;
      }
      for (const a of aenderungen) {
        const m = meldungen.find((x) => x.id === a.id);
        if (m) m.altersklasse = a.neu;
      }

      // Mannschaften dieser Saison, in denen der Schütze steht
      // Ein Filter in der Datenbank (kein zusammengesetzter Index nötig), die Saison im Speicher
      const teamsSnap = await adminDb.collection('km_mannschaften').where('schuetzenIds', 'array-contains', schuetzeId).get();
      const teamDocs = teamsSnap.docs.filter((d) => (d.data() as any).saison === saisonDoc.id);
      if (teamDocs.length === 0) continue;

      let saisonMeldungen: any[] | null = null;
      for (const teamDoc of teamDocs) {
        const team = teamDoc.data() as any;
        const eigene = meldungen.find((m) => m.disziplinId === team.disziplinId);
        const neueKlasse: string | undefined = eigene?.altersklasse || undefined;
        if (!neueKlasse) continue;
        if (!saisonMeldungen) {
          const alle = await adminDb.collection(collection).where('saisonId', '==', saisonDoc.id).get();
          saisonMeldungen = alle.docs.map((d) => d.data());
        }
        const andere = new Set<string>((team.schuetzenIds || []).filter((id: string) => id !== schuetzeId));
        const andereKlassen = saisonMeldungen
          .filter((m) => m.disziplinId === team.disziplinId && andere.has(m.schuetzeId) && m.altersklasse)
          .map((m) => String(m.altersklasse));
        const disziplin = team.disziplinId ? await ladeDisziplin(String(team.disziplinId)) : null;
        if (!passtKlasseZuMitgliedern(disziplin?.spoNummer, andereKlassen, neueKlasse)) {
          ergebnis.teamsBetroffen.push({ teamId: teamDoc.id, name: String(team.name || 'Mannschaft') });
        }
      }
    }
  } catch (error) {
    logError('Altersklassen konnten nicht aktualisiert werden:', error);
    return { geaendert: 0, teamsBetroffen: [] };
  }
  return ergebnis;
}
