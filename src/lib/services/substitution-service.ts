// src/lib/services/substitution-service.ts
import { db } from '@/lib/firebase/config';
import { collection, query, where, getDocsFromServer } from 'firebase/firestore';
import type { ScoreEntry } from '@/types/rwk';
import { logDebug, logError } from '@/lib/utils/secure-logger';

/**
 * Substitution-Information aus Datenbank
 */
export interface SubstitutionInfo {
  teamId: string;
  originalShooterId: string;
  replacementShooterId: string;
  originalShooterName: string;
  replacementShooterName?: string;
  fromRound: number;
  reason?: string;
  type: 'replaced_shooter' | 'new_shooter';
  /**
   * Nur bei Ersatzketten (A durch B, B durch C): beim ersetzten SchÃ¼tzen B die Runde, ab der er selbst
   * eingewechselt wurde. Seine Ergebnisse zÃ¤hlen dann nur von activeFromRound bis vor fromRound.
   */
  activeFromRound?: number;
  /** Liga der Ersetzung (falls im Dokument gespeichert) */
  leagueId?: string | null;
}

/** Rohdaten eines team_substitutions-Dokuments (fÃ¼r baueSubstitutionsMap) */
export interface SubstitutionDokument {
  id: string;
  data: Record<string, any>;
}

/**
 * Zentraler Service für Ersatzschützen-Verwaltung
 * Single Source of Truth: team_substitutions Collection
 */
export class SubstitutionService {
  
  /**
   * Lädt alle Substitutions für ein bestimmtes Jahr
   * 
   * @param competitionYear - Wettkampfjahr
   * @returns Map mit Key: "teamId-shooterId" -> SubstitutionInfo
   */
  static async loadSubstitutions(competitionYear: number): Promise<Map<string, SubstitutionInfo>> {
    try {
      return await this.loadSubstitutionsStrikt(competitionYear);
    } catch (error) {
      logError('Fehler beim Laden der Substitutions:', error);
      // Rückgabe leere Map bei Fehler (Substitutions sind optional)
      return new Map<string, SubstitutionInfo>();
    }
  }

  /**
   * Wie loadSubstitutions, gibt Fehler aber weiter statt eine leere Map zu liefern.
   * Für die Tabellen: Eine leere Liste bei Verbindungsproblemen würde Ersatzschützen
   * falsch werten, dort ist ein Fehler mit erneutem Versuch richtig.
   */
  static async loadSubstitutionsStrikt(competitionYear: number): Promise<Map<string, SubstitutionInfo>> {
    const substitutionsQuery = query(
      collection(db, 'team_substitutions'),
      where('competitionYear', '==', competitionYear)
    );
    // Direkt vom Server: getDocs liefert offline stillschweigend ein leeres Ergebnis aus dem Zwischenspeicher.
    // Die Sortierung nach fromRound erfolgt im Speicher (orderBy wÃ¼rde einen zusÃ¤tzlichen Index benÃ¶tigen).
    const snapshot = await getDocsFromServer(substitutionsQuery);
    const substitutionsMap = this.baueSubstitutionsMap(snapshot.docs.map(d => ({ id: d.id, data: d.data() })));
    logDebug(`Substitutions geladen: ${substitutionsMap.size} EintrÃ¤ge fÃ¼r Jahr ${competitionYear}`);
    return substitutionsMap;
  }

  /**
   * Baut die Map "teamId-shooterId" -> SubstitutionInfo aus den Rohdokumenten (reine Funktion).
   *
   * Eindeutige SchlÃ¼ssel auch in SonderfÃ¤llen:
   * - Ersatz == Original (Umbau-Dialog): kein zweiter Eintrag, der den ersten Ã¼berschreibt.
   *   Typ 'replaced_shooter' (SchÃ¼tze verlÃ¤sst das Team): nur Original-Eintrag, Ergebnisse vor fromRound zÃ¤hlen.
   *   Sonst (z. B. 'individual_to_team'): nur ein Eintrag mit dem gespeicherten Typ, alle Ergebnisse zÃ¤hlen.
   * - Ersatzketten (A durch B ab DG2, B durch C ab DG4): nach fromRound aufsteigend aufgelÃ¶st.
   *   B bleibt 'replaced_shooter' und erhÃ¤lt activeFromRound = 2, zÃ¤hlt also nur in DG2 und DG3.
   */
  static baueSubstitutionsMap(docs: SubstitutionDokument[]): Map<string, SubstitutionInfo> {
    const substitutionsMap = new Map<string, SubstitutionInfo>();

    const gueltig = docs.filter(({ id, data }) => {
      if (!data.teamId || !data.originalShooterId || !data.replacementShooterId || !data.fromRound) {
        logError(`UngÃ¼ltige Substitution-Daten in Dokument ${id}:`, data);
        return false;
      }
      return true;
    });
    // Reihenfolge nach fromRound, bei Gleichstand nach Dokument-ID (deterministisch)
    gueltig.sort((a, b) => (a.data.fromRound - b.data.fromRound) || a.id.localeCompare(b.id));

    for (const { data } of gueltig) {
      const replacementKey = `${data.teamId}-${data.replacementShooterId}`;
      const originalKey = `${data.teamId}-${data.originalShooterId}`;
      const basis = {
        teamId: data.teamId,
        originalShooterId: data.originalShooterId,
        replacementShooterId: data.replacementShooterId,
        originalShooterName: data.originalShooterName,
        replacementShooterName: data.replacementShooterName,
        fromRound: data.fromRound,
        reason: data.reason,
        leagueId: data.leagueId || null,
      };

      if (data.replacementShooterId === data.originalShooterId) {
        if (data.type === 'replaced_shooter') {
          // SchÃ¼tze verlÃ¤sst das Team (Platzhalter-Eintrag des Umbau-Dialogs)
          const vorher = substitutionsMap.get(originalKey);
          substitutionsMap.set(originalKey, {
            ...basis,
            type: 'replaced_shooter',
            ...(vorher?.type === 'new_shooter' ? { activeFromRound: vorher.fromRound } : {}),
          });
        } else if (!substitutionsMap.has(originalKey)) {
          // SchÃ¼tze wechselt in dieses Team: kein Ersatz-Eintrag, der Ergebnisse ausblendet
          substitutionsMap.set(originalKey, { ...basis, type: data.type || 'new_shooter' });
        }
        continue;
      }

      // Kette: Der Original-SchÃ¼tze wurde selbst zuvor eingewechselt
      const vorherOriginal = substitutionsMap.get(originalKey);
      const aktivAb = vorherOriginal && vorherOriginal.type === 'new_shooter' ? vorherOriginal.fromRound : undefined;

      // ErsatzschÃ¼tze (neuer SchÃ¼tze)
      substitutionsMap.set(replacementKey, { ...basis, type: data.type || 'new_shooter' });

      // Ersetzter SchÃ¼tze (alter SchÃ¼tze)
      substitutionsMap.set(originalKey, {
        ...basis,
        type: 'replaced_shooter',
        ...(aktivAb !== undefined ? { activeFromRound: aktivAb } : {}),
      });
    }

    return substitutionsMap;
  }
  
  /**
   * Filtert Scores für Team-Wertung (berücksichtigt Ersatzschützen)
   * 
   * Regeln:
   * - Ersetzte Schützen: Nur Ergebnisse VOR fromRound zählen
   * - Ersatzschützen: Nur Ergebnisse AB fromRound zählen
   * - isSubstitutionCopy Scores werden ignoriert
   * 
   * @param scores - Alle Scores des Teams
   * @param substitutions - Substitution-Map
   * @param teamId - Team-ID für Lookup
   * @returns Gefilterte Scores für Team-Berechnung
   */
  static filterScoresForTeamCalculation(
    scores: ScoreEntry[],
    substitutions: Map<string, SubstitutionInfo>,
    teamId: string
  ): ScoreEntry[] {
    return scores.filter(score => {
      // Ignoriere Substitution-Kopien
      if (score.isSubstitutionCopy === true) {
        return false;
      }
      
      const key = `${teamId}-${score.shooterId}`;
      const substitution = substitutions.get(key);
      
      if (!substitution) {
        return true; // Kein Ersatz, Score zählt
      }
      
      // Ersetzter Schütze: Nur Scores VOR fromRound
      if (substitution.type === 'replaced_shooter') {
        return score.durchgang < substitution.fromRound
          && score.durchgang >= (substitution.activeFromRound ?? 0);
      }
      
      // Ersatzschütze: Nur Scores AB fromRound
      if (substitution.type === 'new_shooter') {
        return score.durchgang >= substitution.fromRound;
      }
      
      return true;
    });
  }
  
  /**
   * Filtert Scores für Einzelwertung (berücksichtigt Ersatzschützen)
   * 
   * Regeln:
   * - Ersetzte Schützen werden komplett ausgeblendet
   * - Ersatzschützen: Nur Ergebnisse AB fromRound zählen
   * - isSubstitutionCopy Scores werden ignoriert
   * 
   * @param scores - Alle Scores
   * @param substitutions - Substitution-Map
   * @returns Gefilterte Scores für Einzelrangliste
   */
  static filterScoresForIndividualRanking(
    scores: ScoreEntry[],
    substitutions: Map<string, SubstitutionInfo>
  ): ScoreEntry[] {
    return scores.filter(score => {
      // Ignoriere Substitution-Kopien
      if (score.isSubstitutionCopy === true) {
        return false;
      }
      
      const key = `${score.teamId}-${score.shooterId}`;
      const substitution = substitutions.get(key);
      
      if (!substitution) {
        return true; // Kein Ersatz, Score zählt
      }
      
      // Ersetzte Schützen komplett ausblenden
      if (substitution.type === 'replaced_shooter') {
        return false;
      }
      
      // Ersatzschütze: Nur Scores AB fromRound
      if (substitution.type === 'new_shooter') {
        return score.durchgang >= substitution.fromRound;
      }
      
      return true;
    });
  }
  
  /**
   * Gibt Set aller ersetzten Schützen-IDs zurück
   * 
   * @param substitutions - Substitution-Map
   * @returns Set von Schützen-IDs die ersetzt wurden
   */
  static getReplacedShooterIds(substitutions: Map<string, SubstitutionInfo>): Set<string> {
    const replacedIds = new Set<string>();
    
    substitutions.forEach(sub => {
      if (sub.type === 'replaced_shooter') {
        replacedIds.add(sub.originalShooterId);
      }
    });
    
    return replacedIds;
  }
  
  /**
   * Prüft ob ein Schütze in einem Team ersetzt wurde
   * 
   * @param teamId - Team-ID
   * @param shooterId - Schützen-ID
   * @param substitutions - Substitution-Map
   * @returns true wenn Schütze ersetzt wurde
   */
  static isReplacedShooter(
    teamId: string,
    shooterId: string,
    substitutions: Map<string, SubstitutionInfo>
  ): boolean {
    const key = `${teamId}-${shooterId}`;
    const substitution = substitutions.get(key);
    return substitution?.type === 'replaced_shooter';
  }
  
  /**
   * Prüft ob ein Schütze ein Ersatzschütze ist
   * 
   * @param teamId - Team-ID
   * @param shooterId - Schützen-ID
   * @param substitutions - Substitution-Map
   * @returns SubstitutionInfo wenn Ersatzschütze, sonst null
   */
  static getSubstitutionInfo(
    teamId: string,
    shooterId: string,
    substitutions: Map<string, SubstitutionInfo>
  ): SubstitutionInfo | null {
    const key = `${teamId}-${shooterId}`;
    const substitution = substitutions.get(key);
    return substitution?.type === 'new_shooter' ? substitution : null;
  }
}
