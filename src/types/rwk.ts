export type FirestoreLeagueSpecificDiscipline = 'KK' | 'KKP' | 'KKG' | 'LG' | 'LGA' | 'LGS' | 'LP' | 'LPA' | 'LD';

export interface Season {
  id: string;
  name: string;
  competitionYear: number;
  type: string;
  status: 'Vorbereitung' | 'Anmeldung möglich' | 'Laufend' | 'Abgeschlossen';
  startDate?: Date;
  endDate?: Date;
  meldestart?: string;   // Meldefenster-Öffnung (ISO "YYYY-MM-DD"); Cron öffnet ab diesem Tag automatisch
  meldeschluss?: string; // Meldeschluss-Datum (ISO "YYYY-MM-DD"), v.a. bei Status "Anmeldung möglich"
  wettkampfende?: string; // Ende des Wettkampfs / Abgabeschluss (ISO "YYYY-MM-DD"); für Abgabetermin auf Listen
}

export interface League {
  id: string;
  name: string;
  shortName?: string;
  type: FirestoreLeagueSpecificDiscipline;
  seasonId: string;
  competitionYear: number;
  order?: number;
  shotSettings?: {
    discipline: string;
    shotCount: number;
    maxRings: number;
    description?: string;
    customDiscipline?: string;
  };
}

export interface Club {
  id: string;
  name: string;
  shortName?: string;
  clubNumber?: string; // Vereinsnummer (Format "08-XXX"), real im Dokument vorhanden
  address?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  /** Welche Disziplinen der Verein ausrichten kann (Standkapazität): 'LG' | 'KKG' | 'KKP' */
  ausrichterDisziplinen?: string[];
  /** Google-Maps-Link zur Anfahrt (Schützenhaus/Stand). Für den Anfahrt-Link an Terminen. */
  mapsUrl?: string;
  /** Vereins-Homepage (Website-Link). Öffentlich in der Vereins-Übersicht. */
  homepageUrl?: string;
  /** Verein hat keine eigenen Stände (z. B. Schießsportgemeinschaft). Dann entfallen
   *  Standkapazität und Anfahrt-Link, und die Übersichten markieren ihn nicht als "offen". */
  keineEigenenStaende?: boolean;
}

export interface Team {
  id: string;
  name: string;
  clubId: string;
  leagueId?: string | null; // Kann null sein bei VV-erstellten Teams
  leagueType?: FirestoreLeagueSpecificDiscipline | null; // Disziplin auch ohne Liga-Zuweisung
  seasonId: string;
  competitionYear: number;
  shooterIds: string[];
  captainName?: string;
  captainEmail?: string;
  captainPhone?: string;
  teamLeader?: string; // Legacy
  teamLeaderEmail?: string; // Legacy
  teamLeaderPhone?: string; // Legacy
  outOfCompetition?: boolean;
  outOfCompetitionReason?: string;
}

export interface TeamValidationInfo extends Team {
  leagueCompetitionYear?: number;
  currentShooterCount: number;
}

export interface Shooter {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  title?: string;
  gender: 'male' | 'female' | 'unknown';
  birthYear?: number;
  birthDate?: Date;
  clubId?: string; // EINZIGES Vereinsfeld (Neuanlage/Update schreiben nur dieses)
  rwkClubId?: string; // Legacy (Altdaten) — wird nicht mehr geschrieben
  isActive?: boolean; // false = Soft-Delete (aus Verwaltungslisten ausgeblendet)
  teamIds?: string[]; // Array der Team-IDs, in denen der Schütze ist
  // Kontakt-/Stammdaten (real vorhanden, u.a. aus Mitcom-Import)
  email?: string;
  telefon?: string;
  mobil?: string;
  phone?: string; // Legacy-Feld (frühere RWK-Anlage) — nur Lese-Fallback
  strasse?: string;
  plz?: string;
  ort?: string;
  // KM-spezifische Felder
  mitgliedsnummer?: string; // Mitgliedsnummer im eigenen Verein (Mitcom-Spalte "Mitgliedsnummer", ohne führende 0)
  verbandsnummer?: string; // Verbandsnummer vom Erstverein, nur bei Doppelmitgliedern (ohne führende 0)
  hinweis?: string; // Anmerkung zum Mitglied (z. B. "nicht in der Mitcom-Liste"), in der Mitgliederliste sichtbar
  sondergenehmigung?: boolean; // Für Schützen unter 12 Jahren
  kmClubId?: string; // Legacy (Altdaten) — wird nicht mehr geschrieben
  kmStartrechte?: Record<string, string>; // Startrechte je Disziplin/Bereich für KM
  // Meta / Herkunft / Audit
  genderGuessed?: boolean;
  source?: string; // 'mitcom_import' | 'manual' | 'migration_excel' | 'auto-from-scores'
  createdBy?: string;
  createdAt?: any;
  importedAt?: any;
  updatedAt?: any;
  deletedAt?: any;
  deletedBy?: string;
}

// Wettkampfklassen für automatische Zuordnung
export interface AgeClass {
  id: string;
  name: string;
  gender: 'male' | 'female' | 'mixed';
  minBirthYear: number;
  maxBirthYear: number;
  competitionYear: number;
  discipline?: FirestoreLeagueSpecificDiscipline;
}

// Funktion zur Berechnung der Altersklasse
export function calculateAgeClass(birthYear: number, gender: 'male' | 'female', competitionYear: number = 2026, discipline?: 'auflage' | 'freihand'): string {
  const age = competitionYear - birthYear;
  const genderSuffix = gender === 'male' ? ' m' : ' w';
  
  // Basis-Altersklassen (für Freihand oder wenn keine Disziplin angegeben)
  if (!discipline || discipline === 'freihand') {
    if (age <= 14) return 'Schüler' + genderSuffix;
    if (age <= 16) return 'Jugend' + genderSuffix;
    if (age <= 18) return 'Junioren II' + genderSuffix;
    if (age <= 20) return 'Junioren I' + genderSuffix;
    if (age <= 40) return gender === 'male' ? 'Herren I' : 'Damen I';
    if (age <= 50) return gender === 'male' ? 'Herren II' : 'Damen II';
    if (age <= 60) return gender === 'male' ? 'Herren III' : 'Damen III';
    if (age <= 70) return gender === 'male' ? 'Herren IV' : 'Damen IV';
    return gender === 'male' ? 'Herren V' : 'Damen V';
  }
  
  // Auflage-spezifische Altersklassen (nur Schüler 12-14 und Senioren ab 41)
  if (discipline === 'auflage') {
    if (age >= 12 && age <= 14) return 'Schüler' + genderSuffix;
    if (age >= 41 && age <= 50) return gender === 'male' ? 'Senioren 0' : 'Seniorinnen 0';
    if (age >= 51 && age <= 60) return gender === 'male' ? 'Senioren I' : 'Seniorinnen I';
    if (age >= 61 && age <= 65) return gender === 'male' ? 'Senioren II' : 'Seniorinnen II';
    if (age >= 66 && age <= 70) return gender === 'male' ? 'Senioren III' : 'Seniorinnen III';
    if (age >= 71 && age <= 75) return gender === 'male' ? 'Senioren IV' : 'Seniorinnen IV';
    if (age >= 76 && age <= 80) return gender === 'male' ? 'Senioren V' : 'Seniorinnen V';
    if (age >= 81) return gender === 'male' ? 'Senioren VI' : 'Seniorinnen VI';
    return '-'; // Alle anderen Altersgruppen nicht für Auflage zugelassen
  }
  
  return '-';
}

export function getBirthYearFromAge(age: number, competitionYear: number = 2026): number {
  return competitionYear - age;
}

export interface ScoreEntry {
  id: string;
  shooterId: string;
  shooterName: string;
  shooterGender?: string;
  teamId: string;
  teamName: string;
  clubId: string;
  leagueId: string;
  leagueType: FirestoreLeagueSpecificDiscipline;
  competitionYear: number;
  durchgang: number;
  totalRinge: number;
  scoreInputType: 'regular' | 'pre' | 'post';
  enteredByUserId?: string;
  enteredByUserName?: string;
  entryTimestamp?: any;
  teamOutOfCompetition?: boolean;
  teamOutOfCompetitionReason?: string;
  isSubstitutionCopy?: boolean;
}

// Neue Interfaces für Ersatzschützen
export interface TeamSubstitution {
  id: string;
  teamId: string;
  teamName: string;
  leagueId: string;
  competitionYear: number;
  originalShooterId: string;
  originalShooterName: string;
  replacementShooterId: string;
  replacementShooterName: string;
  substitutionDate: Date;
  fromRound: number; // Ab welchem Durchgang der Ersatz gilt
  type: 'individual_to_team' | 'new_shooter';
  reason?: string; // z.B. "Krankheit", "Umzug", etc.
  transferredResults?: ScoreEntry[]; // Bei Einzelschütze → Team
  createdByUserId: string;
  createdByUserName: string;
  createdAt: Date;
}

export interface UserPermission {
  uid: string;
  email: string;
  displayName?: string;
  role?: 'admin' | 'superadmin' | 'vereinsvertreter' | 'mannschaftsfuehrer' | 'km_orga';
  clubId?: string;
  assignedClubId?: string;
  representedClubs?: string[];
  isActive?: boolean;
  createdAt?: Date;
  lastLogin?: Date;
  // Neue 3-Ebenen-Struktur
  platformRole?: string;
  kvRoles?: Record<string, string>;
  clubRoles?: Record<string, string>;
}

export interface SupportTicket {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category: 'bug' | 'feature' | 'question' | 'other';
  createdAt: Date;
  updatedAt?: Date;
  resolvedAt?: Date;
  assignedTo?: string;
  response?: string;
}

export interface Document {
  id: string;
  title: string;
  description?: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  category: 'ausschreibung' | 'protokoll' | 'sonstiges';
  uploadedBy: string;
  uploadedAt: Date;
  isPublic: boolean;
  downloadCount?: number;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  userEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  changes?: Record<string, any>;
  timestamp: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface LeagueUpdateEntry {
  id: string;
  leagueId: string;
  leagueName: string;
  leagueType: FirestoreLeagueSpecificDiscipline;
  competitionYear: number;
  timestamp: Date;
  action: string;
}

// UI-spezifische Typen
export type UIDisciplineSelection = 'KK' | 'LG';

export interface UIDisciplineFilterOption {
  value: UIDisciplineSelection;
  label: string;
  firestoreTypes: FirestoreLeagueSpecificDiscipline[];
}

export interface LeagueDisciplineOption {
  value: FirestoreLeagueSpecificDiscipline;
  label: string;
}

export interface CompetitionDisplayConfig {
  year: number;
  discipline: UIDisciplineSelection;
  displayName: string;
}

export interface ShooterDisplayResults {
  shooterId: string;
  shooterName: string;
  shooterGender: string;
  results: { [key: string]: number | null };
  total: number | null;
  average: number | null;
  roundsShot: number;
  teamId: string;
  leagueId: string;
  competitionYear: number;
  leagueType: FirestoreLeagueSpecificDiscipline;
  isSubstitute?: boolean;
  substitutionInfo?: {
    fromRound: number;
    originalShooterName: string;
    replacementShooterName: string;
    reason: string;
  };
  /** Ersatzschütze: Durchgänge vor der Einwechslung, deren Ergebnis vom ersetzten Schützen übernommen wurde (nur Anzeige). */
  inheritedRounds?: number[];
  /** Name des Schützen, von dem die Ergebnisse übernommen wurden. */
  inheritedFromName?: string;
}

export interface TeamDisplay {
  id: string;
  name: string;
  clubId: string;
  clubName: string;
  leagueId: string;
  competitionYear: number;
  shooterIds: string[];
  shootersResults: ShooterDisplayResults[];
  roundResults: { [key: string]: number | null };
  totalScore: number | null;
  averageScore: number | null;
  numScoredRounds: number;
  leagueType: FirestoreLeagueSpecificDiscipline;
  teamLeader?: string;
  teamLeaderEmail?: string;
  teamLeaderPhone?: string;
  outOfCompetition?: boolean;
  outOfCompetitionReason?: string;
  istEinzelwertung?: boolean; // <3 Schützen: außer Wertung, kein Rang, als "Einzel" gekennzeichnet
  rank?: number | null;
  sortingScore?: number;
  sortingAverage?: number;
}

export interface IndividualShooterDisplayData {
  shooterId: string;
  shooterName: string;
  firstName?: string;
  lastName?: string;
  title?: string;
  shooterGender: string;
  teamName: string;
  results: { [key: string]: number | null };
  individualResults?: { [key: string]: number | null }; // Für Substitutions-Filter
  totalScore: number;
  averageScore: number | null;
  roundsShot: number;
  competitionYear?: number;
  leagueId?: string;
  leagueType?: FirestoreLeagueSpecificDiscipline;
  teamOutOfCompetition?: boolean;
  teamOutOfCompetitionReason?: string;
  rank?: number | null;
  isSubstitute?: boolean;
  isReplacedShooter?: boolean;
  substitutionInfo?: { isSubstitute?: boolean; fromRound?: number; originalShooterName?: string } | null;
  /** Ersatzschütze: Durchgänge, deren Ergebnis vom ersetzten Schützen übernommen wurde (zählt in Gesamt/Schnitt). */
  inheritedRounds?: number[];
  /** Name des Schützen, von dem die Ergebnisse übernommen wurden. */
  inheritedFromName?: string;
}

export interface LeagueDisplay {
  id: string;
  name: string;
  shortName?: string;
  type: FirestoreLeagueSpecificDiscipline;
  seasonId: string;
  competitionYear: number;
  order?: number;
  teams: TeamDisplay[];
  individualLeagueShooters: IndividualShooterDisplayData[];
}

export interface AggregatedCompetitionData {
  id: string;
  config: CompetitionDisplayConfig;
  leagues: LeagueDisplay[];
}

export interface PendingScoreEntry {
  tempId: string;
  seasonId: string;
  seasonName: string;
  leagueId: string;
  leagueName: string;
  leagueType: FirestoreLeagueSpecificDiscipline;
  teamId: string;
  teamName: string;
  clubId: string;
  shooterId: string;
  shooterName: string;
  shooterGender: string;
  durchgang: number;
  totalRinge: number;
  scoreInputType: 'regular' | 'pre' | 'post';
  competitionYear: number;
  /** Mannschaft des eintragenden Vereins in derselben Liga (Nachweis für die Datenbank-Regeln). */
  meldendeTeamId?: string;
  // OCR-spezifische Felder
  isOCRGenerated?: boolean;
  ocrConfidence?: number;
  ocrSource?: string;
}

export interface VereinContextType {
  userPermission: UserPermission | null;
  loadingPermissions: boolean;
  permissionError: string | null;
  assignedClubId: string | null;
  assignedClubIdArray: string[];
  currentClubId: string | null;
  switchClub: (clubId: string) => void;
}

// Konstanten
export const MAX_SHOOTERS_PER_TEAM = 3;

export const uiDisciplineFilterOptions: UIDisciplineFilterOption[] = [
  { value: 'KK', label: 'Kleinkaliber', firestoreTypes: ['KK', 'KKP', 'KKG'] },
  { value: 'LG', label: 'Luftdruck', firestoreTypes: ['LG', 'LGA', 'LGS', 'LP', 'LPA', 'LD'] },
];

export const leagueDisciplineOptions: LeagueDisciplineOption[] = [
  { value: 'KK', label: 'Kleinkaliber Gewehr' },
  { value: 'KKP', label: 'Kleinkaliber Pistole' },
  { value: 'KKG', label: 'Kleinkaliber Gewehr (Gruppe)' },
  { value: 'LG', label: 'Luftgewehr' },
  { value: 'LGA', label: 'Luftgewehr Auflage' },
  { value: 'LGS', label: 'Luftgewehr Freihand' },
  { value: 'LP', label: 'Luftpistole' },
  { value: 'LPA', label: 'Luftpistole Auflage' },
];

export function getUIDisciplineValueFromSpecificType(specificType: FirestoreLeagueSpecificDiscipline): UIDisciplineSelection {
  if (['KK', 'KKP', 'KKG'].includes(specificType)) return 'KK';
  if (['LG', 'LGA', 'LGS', 'LP', 'LPA', 'LD'].includes(specificType)) return 'LG';
  return 'KK';
}

export function getDisciplineCategory(leagueType?: FirestoreLeagueSpecificDiscipline): string | null {
  if (!leagueType) return null;
  if (['KK', 'KKP', 'KKG'].includes(leagueType)) return 'KK';
  if (['LG', 'LGA', 'LGS', 'LP', 'LPA', 'LD'].includes(leagueType)) return 'LG';
  return null;
}
