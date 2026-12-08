// Testnutzer und Testdaten (keine echten Personendaten).
// Alle Nutzer entsprechen der Liste in docs/FIRESTORE-RULES-VORSCHLAG.md (Test-Checkliste).

export const USERS = {
  admin:      { uid: 'u_admin',      email: 'admin@rwk-einbeck.de', perms: null, label: 'Admin (admin@, email_verified)' },
  kmOrga:     { uid: 'u_kmorga',     email: 'kmorga@test.de',   perms: { kvRoles: { kv1: 'KV_KM_ORGA' } }, label: 'KM-Orga (kvRoles)' },
  kmOrgaAlt:  { uid: 'u_kmorga_alt', email: 'kmorga2@test.de',  perms: { kvRole: 'KV_KM_ORGA' }, label: 'KM-Orga (Altform kvRole)' },
  slA:        { uid: 'u_sl_a',       email: 'sl.a@test.de',     perms: { clubRoles: { A: 'SPORTLEITER' } }, label: 'Sportleiter A' },
  vsA:        { uid: 'u_vs_a',       email: 'vs.a@test.de',     perms: { clubRoles: { A: 'VORSTAND' } }, label: 'Vorstand A' },
  mfA:        { uid: 'u_mf_a',       email: 'mf.a@test.de',     perms: { clubRoles: { A: 'MANNSCHAFTSFUEHRER' } }, label: 'Mannschaftsführer A (clubRoles)' },
  legMfA:     { uid: 'u_legmf_a',    email: 'legmf.a@test.de',  perms: { role: 'mannschaftsfuehrer', clubId: 'A' }, label: 'Legacy mannschaftsfuehrer clubId A' },
  legVvA:     { uid: 'u_legvv_a',    email: 'legvv.a@test.de',  perms: { role: 'vereinsvertreter', clubId: 'A' }, label: 'Legacy vereinsvertreter clubId A' },
  multi:      { uid: 'u_multi',      email: 'multi@test.de',    perms: { clubRoles: { A: 'SPORTLEITER', B: 'MANNSCHAFTSFUEHRER' } }, label: 'Mehrfachverein (SL A, MF B)' },
  onlyB:      { uid: 'u_only_b',     email: 'only.b@test.de',   perms: { clubRoles: { B: 'SPORTLEITER' } }, label: 'Sportleiter nur B' },
  noRoles:    { uid: 'u_noroles',    email: 'norole@test.de',   perms: { userType: 'INDIVIDUAL', displayName: 'Social Nutzer' }, label: 'angemeldet ohne Rollen' },
  anon:       { uid: null,           email: null,               perms: null, label: 'nicht angemeldet' },
};

// Ausgangsdaten (werden vor JEDEM Testfall mit deaktivierten Rules geschrieben)
export const SEED = {
  clubs: {
    A: { name: 'Verein A', isActive: true },
    B: { name: 'Verein B', isActive: true },
  },
  'clubs/A/members': { m1: { name: 'Mitglied A', iban: 'DE00A' } },
  'clubs/B/members': { m1: { name: 'Mitglied B', iban: 'DE00B' } },
  shooters: {
    shA1: { name: 'Anna Alpha', firstName: 'Anna', lastName: 'Alpha', gender: 'female', clubId: 'A', teamIds: ['tA'], isActive: true, birthYear: 1980, mitgliedsnummer: '1001' },
    shA2: { name: 'Axel Alpha', firstName: 'Axel', lastName: 'Alpha', gender: 'male', clubId: 'A', teamIds: [], isActive: true },
    shB1: { name: 'Berta Beta', firstName: 'Berta', lastName: 'Beta', gender: 'female', clubId: 'B', teamIds: ['tB'], isActive: true },
    // Gastschütze: Hauptverein B, KM-Verein A (Vereinsseite A lädt ihn über kmClubId)
    shKm: { name: 'Gast Km', firstName: 'Gast', lastName: 'Km', gender: 'male', clubId: 'B', kmClubId: 'A', teamIds: [] },
    // Altdatensatz ohne clubId, nur kmClubId
    shKmOnly: { name: 'Nur Km', firstName: 'Nur', lastName: 'Km', gender: 'male', kmClubId: 'A', teamIds: [] },
  },
  rwk_teams: {
    tA: { name: 'A 1', clubId: 'A', competitionYear: 2026, leagueId: 'lg1', leagueType: 'KK', shooterIds: ['shA1'], captainName: '', captainEmail: '', captainPhone: '' },
    tB: { name: 'B 1', clubId: 'B', competitionYear: 2026, leagueId: 'lg1', leagueType: 'KK', shooterIds: ['shB1'], captainName: '', captainEmail: '', captainPhone: '' },
    // Liga lg2: Verein A schießt dort NICHT mit
    tB2: { name: 'B 2', clubId: 'B', competitionYear: 2026, leagueId: 'lg2', leagueType: 'LP', shooterIds: [], captainName: '', captainEmail: '', captainPhone: '' },
    tC2: { name: 'C 2', clubId: 'C', competitionYear: 2026, leagueId: 'lg2', leagueType: 'LP', shooterIds: [], captainName: '', captainEmail: '', captainPhone: '' },
    // Volle Liga lg1: 8 weitere Mannschaften verschiedener Vereine (Grenze von 20 Dokument-Abrufen je Batch)
    ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`tL${i}`, { name: `L ${i}`, clubId: `V${i}`, competitionYear: 2026, leagueId: 'lg1', leagueType: 'KK', shooterIds: [] }])),
    // Team ohne clubId in lg1
    tOhne: { name: 'Ohne Verein', competitionYear: 2026, leagueId: 'lg1', leagueType: 'KK', shooterIds: [] },
  },
  km_meldungen: {
    mA: { clubId: 'A', jahr: 2026, status: 'offen' },
    mB: { clubId: 'B', jahr: 2026, status: 'offen' },
  },
  rwk_scores_2026_KK: { sc1: { shooterId: 'shA1', teamId: 'tA', clubId: 'A', durchgang: 1, totalRinge: 280, competitionYear: 2026, leagueType: 'KK' } },
  league_updates: { lu1: { leagueId: 'lg1', leagueName: 'Liga 1', competitionYear: 2026, action: 'results_added' } },
  audit_logs: { au1: { userId: 'u_sl_a', action: 'create', entityType: 'score' } },
  login_events: { le1: { type: 'failed', email: 'x@test.de' } },
};
