// Testfälle. soll = gewünschtes Ergebnis mit den Kandidaten-Rules (firestore.rules.vorschlag).
// typ 'sec' = Punkt aus der Test-Checkliste (docs/FIRESTORE-RULES-VORSCHLAG.md)
// typ 'app' = realer Client-Schreibpfad, muss mit den Kandidaten-Rules ERLAUBT bleiben
// docSoll   = Erwartung der Checkliste, falls der Kandidat bewusst abweicht
// vorbestehend = Verhalten ist unabhängig vom Vorschlag (gilt für beide Rules gleich)
import {
  doc, collection, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, writeBatch,
  serverTimestamp, Timestamp, arrayUnion, arrayRemove, query, limit,
} from 'firebase/firestore';

export const CASES = [];
function add(id, typ, area, desc, user, soll, op, extra = {}) {
  const mitUid = (db, uid) => { UID = uid; return op(db, uid); };
  CASES.push({ id, typ, area, desc, user, soll, op: mitUid, ...extra });
}
const A = 'ALLOW', D = 'DENY';

// ------------------------------------------------------------------ A
add('A1', 'sec', 'A', 'Legacy-MF A ändert rwk_teams von Verein B', 'legMfA', D,
  db => updateDoc(doc(db, 'rwk_teams/tB'), { captainName: 'x' }));
add('A2', 'sec', 'A', 'Legacy-MF A ändert rwk_teams von Verein A', 'legMfA', A,
  db => updateDoc(doc(db, 'rwk_teams/tA'), { captainName: 'x' }));
add('A3', 'sec', 'A', 'MF A (clubRoles) ändert km_meldungen Verein A', 'mfA', D,
  db => updateDoc(doc(db, 'km_meldungen/mA'), { status: 'x' }));
add('A3b', 'sec', 'A', 'Legacy-MF A ändert km_meldungen Verein A', 'legMfA', D,
  db => updateDoc(doc(db, 'km_meldungen/mA'), { status: 'x' }));
add('A3c', 'sec', 'A', 'Legacy-Vereinsvertreter A ändert km_meldungen A (Legacy dort entfernt; Client schreibt km_meldungen nicht)', 'legVvA', D,
  db => updateDoc(doc(db, 'km_meldungen/mA'), { status: 'x' }));
add('A3d', 'sec', 'A', 'Legacy-MF A ändert km_meldungen Verein B', 'legMfA', D,
  db => updateDoc(doc(db, 'km_meldungen/mB'), { status: 'x' }));
add('A4', 'sec', 'A', 'Legacy-MF A ändert Verein B (clubs/B)', 'legMfA', D,
  db => updateDoc(doc(db, 'clubs/B'), { anfahrtLink: 'x' }));
add('A5', 'sec', 'A', 'Legacy-MF A liest clubs/B/members/m1 (IBAN)', 'legMfA', D,
  db => getDoc(doc(db, 'clubs/B/members/m1')));
add('A6', 'sec', 'A', 'Legacy-MF A löscht rwk_teams von Verein B', 'legMfA', D,
  db => deleteDoc(doc(db, 'rwk_teams/tB')));
add('A7', 'sec', 'A', 'Sportleiter A ändert km_meldungen A', 'slA', A,
  db => updateDoc(doc(db, 'km_meldungen/mA'), { status: 'x' }));
add('A8', 'sec', 'A', 'Vorstand A ändert km_meldungen A', 'vsA', A,
  db => updateDoc(doc(db, 'km_meldungen/mA'), { status: 'x' }));
add('A9', 'sec', 'A', 'KM-Orga ändert km_meldungen B', 'kmOrga', A,
  db => updateDoc(doc(db, 'km_meldungen/mB'), { status: 'x' }));
add('A10', 'sec', 'A', 'Mehrfachverein (MF in B) ändert km_meldungen B', 'multi', D,
  db => updateDoc(doc(db, 'km_meldungen/mB'), { status: 'x' }));
add('A11', 'sec', 'A', 'Sportleiter nur B ändert rwk_teams von A', 'onlyB', D,
  db => updateDoc(doc(db, 'rwk_teams/tA'), { captainName: 'x' }));
add('A12', 'sec', 'A', 'Legacy-Vereinsvertreter A ändert clubs/A (VereinsdatenCard)', 'legVvA', A,
  db => updateDoc(doc(db, 'clubs/A'), { anfahrtLink: 'x' }));
add('A13', 'sec', 'A', 'Legacy-Vereinsvertreter A ändert clubs/B', 'legVvA', D,
  db => updateDoc(doc(db, 'clubs/B'), { anfahrtLink: 'x' }));
add('A14', 'sec', 'A', 'Legacy-MF A liest clubs/A/members/m1 (eigener Verein)', 'legMfA', A,
  db => getDoc(doc(db, 'clubs/A/members/m1')));

// ------------------------------------------------------------------ B (Schützen schreiben)
add('B1', 'sec', 'B', 'Sportleiter A ändert Schütze A (teamIds, erlaubtes Feld)', 'slA', A,
  db => updateDoc(doc(db, 'shooters/shA1'), { teamIds: arrayUnion('t9') }));
add('B2', 'sec', 'B', 'Sportleiter A ändert Schütze von Verein B', 'slA', D,
  db => updateDoc(doc(db, 'shooters/shB1'), { teamIds: arrayUnion('t9') }));
add('B3', 'sec', 'B', 'Sportleiter A ändert clubId eines Schützen A -> B', 'slA', D,
  db => updateDoc(doc(db, 'shooters/shA1'), { clubId: 'B' }));
add('B4', 'sec', 'B', 'Admin ändert beliebigen Schützen (B)', 'admin', A,
  db => updateDoc(doc(db, 'shooters/shB1'), { clubId: 'A', name: 'neu' }));
add('B5', 'sec', 'B', 'KM-Orga ändert beliebigen Schützen (B, inkl. clubId)', 'kmOrga', A,
  db => updateDoc(doc(db, 'shooters/shB1'), { clubId: 'A', name: 'neu' }));
add('B5b', 'sec', 'B', 'KM-Orga (Altform kvRole) ändert Schützen B', 'kmOrgaAlt', A,
  db => updateDoc(doc(db, 'shooters/shB1'), { name: 'neu' }));
add('B6', 'sec', 'B', 'Sportleiter A ändert Schütze A mit nicht erlaubtem Feld (kmStartrechte)', 'slA', D,
  db => updateDoc(doc(db, 'shooters/shA1'), { kmStartrechte: { KK: true } }));
add('B6b', 'sec', 'B', 'Sportleiter A setzt kmClubId eines eigenen Schützen', 'slA', D,
  db => updateDoc(doc(db, 'shooters/shA1'), { kmClubId: 'B' }));
add('B7', 'sec', 'B', 'angemeldet ohne Rollen ändert Schütze A', 'noRoles', D,
  db => updateDoc(doc(db, 'shooters/shA1'), { teamIds: arrayUnion('t9') }));
add('B8', 'sec', 'B', 'nicht angemeldet ändert Schütze A', 'anon', D,
  db => updateDoc(doc(db, 'shooters/shA1'), { teamIds: arrayUnion('t9') }));
add('B9', 'sec', 'B', 'Sportleiter nur B ändert Schütze A', 'onlyB', D,
  db => updateDoc(doc(db, 'shooters/shA1'), { teamIds: arrayUnion('t9') }));
add('B10', 'sec', 'B', 'Sportleiter A legt Schütze mit clubId A an', 'slA', A,
  db => setDoc(doc(collection(db, 'shooters')), { name: 'Neu Neu', clubId: 'A', teamIds: [] }));
add('B11', 'sec', 'B', 'Sportleiter A legt Schütze mit clubId B an', 'slA', D,
  db => setDoc(doc(collection(db, 'shooters')), { name: 'Neu Neu', clubId: 'B', teamIds: [] }));
add('B12', 'sec', 'B', 'angemeldet ohne Rollen legt Schütze an', 'noRoles', D,
  db => setDoc(doc(collection(db, 'shooters')), { name: 'Neu Neu', clubId: 'A', teamIds: [] }));
add('B13', 'sec', 'B', 'Sportleiter A legt Schütze OHNE clubId an (beliebige Felder)', 'slA', D,
  db => setDoc(doc(collection(db, 'shooters')), { name: 'Neu Neu', teamIds: [] }));
add('B14', 'sec', 'B', 'Sportleiter A löscht Schütze A', 'slA', D, db => deleteDoc(doc(db, 'shooters/shA1')));
add('B15', 'sec', 'B', 'Admin löscht Schütze A (Rules: nur Admin-SDK)', 'admin', D, db => deleteDoc(doc(db, 'shooters/shA1')));
add('B16', 'sec', 'B', 'anonym liest Schütze (Stufe 1: bleibt öffentlich)', 'anon', A, db => getDoc(doc(db, 'shooters/shA1')));
add('B17', 'sec', 'B', 'Mannschaftsführer A (clubRoles) ändert Schütze A (teamIds)', 'mfA', A,
  db => updateDoc(doc(db, 'shooters/shA1'), { teamIds: arrayUnion('t9') }));
add('B18', 'sec', 'B', 'Vorstand A ändert Schütze A (teamIds)', 'vsA', A,
  db => updateDoc(doc(db, 'shooters/shA1'), { teamIds: arrayUnion('t9') }));
add('B19', 'sec', 'B', 'Legacy-MF A ändert Schütze B', 'legMfA', D,
  db => updateDoc(doc(db, 'shooters/shB1'), { teamIds: arrayUnion('t9') }));
add('B20', 'sec', 'B', 'Legacy-MF A ändert Schütze A', 'legMfA', A,
  db => updateDoc(doc(db, 'shooters/shA1'), { teamIds: arrayUnion('t9') }));
add('B21', 'sec', 'B', 'Legacy-Vereinsvertreter A ändert Schütze A', 'legVvA', A,
  db => updateDoc(doc(db, 'shooters/shA1'), { teamIds: arrayUnion('t9') }));
add('B22', 'sec', 'B', 'Mehrfachverein (SL A, MF B) ändert Schütze B (als MF)', 'multi', A,
  db => updateDoc(doc(db, 'shooters/shB1'), { teamIds: arrayUnion('t9') }));
add('B23', 'sec', 'B', 'Sportleiter A ändert Gastschützen (clubId B, kmClubId A), teamIds', 'slA', A,
  db => updateDoc(doc(db, 'shooters/shKm'), { teamIds: arrayUnion('t9') }));
add('B24', 'sec', 'B', 'Sportleiter B ändert Gastschützen (clubId B, kmClubId A): Hauptverein', 'onlyB', A,
  db => updateDoc(doc(db, 'shooters/shKm'), { teamIds: arrayUnion('t9') }));
add('B25', 'sec', 'B', 'Sportleiter A ändert Altschützen ohne clubId, kmClubId A', 'slA', A,
  db => updateDoc(doc(db, 'shooters/shKmOnly'), { teamIds: arrayUnion('t9') }));

// ------------------------------------------------------------------ C (user_permissions lesen)
add('C1', 'sec', 'C', 'nicht angemeldet liest user_permissions/{uid}', 'anon', D, db => getDoc(doc(db, 'user_permissions/u_sl_a')));
add('C2', 'sec', 'C', 'nicht angemeldet listet Collection user_permissions', 'anon', D, db => getDocs(query(collection(db, 'user_permissions'), limit(5))));
add('C3', 'sec', 'C', 'Nutzer liest eigenes Dokument', 'slA', A, db => getDoc(doc(db, 'user_permissions/u_sl_a')));
add('C4', 'sec', 'C', 'Nutzer liest fremdes Dokument', 'slA', D, db => getDoc(doc(db, 'user_permissions/u_vs_a')));
add('C5', 'sec', 'C', 'Admin liest Collection user_permissions (Benutzerverwaltung, E-Mail-System)', 'admin', A,
  db => getDocs(query(collection(db, 'user_permissions'))));
add('C5b', 'sec', 'C', 'Admin liest fremdes Dokument', 'admin', A, db => getDoc(doc(db, 'user_permissions/u_sl_a')));
add('C6', 'sec', 'C', 'Nutzer ändert eigene clubRoles', 'slA', D,
  db => updateDoc(doc(db, 'user_permissions/u_sl_a'), { clubRoles: { A: 'SPORTLEITER', B: 'SPORTLEITER' } }));
add('C6b', 'sec', 'C', 'Nutzer setzt eigene platformRole SUPER_ADMIN', 'slA', D,
  db => updateDoc(doc(db, 'user_permissions/u_sl_a'), { platformRole: 'SUPER_ADMIN' }));
add('C6c', 'sec', 'C', 'Nutzer ohne Rollen setzt role=superadmin', 'noRoles', D,
  db => updateDoc(doc(db, 'user_permissions/u_noroles'), { role: 'superadmin' }));
add('C7', 'sec', 'C', 'KM-Orga liest fremdes Dokument (im Kandidat bewusst nicht erlaubt, kein Client-Bedarf)', 'kmOrga', D,
  db => getDoc(doc(db, 'user_permissions/u_sl_a')));
add('C8', 'sec', 'C', 'Nutzer ohne Rollen listet Collection', 'noRoles', D, db => getDocs(query(collection(db, 'user_permissions'), limit(5))));
for (const u of ['kmOrga', 'kmOrgaAlt', 'slA', 'vsA', 'mfA', 'legMfA', 'legVvA', 'multi', 'onlyB', 'noRoles']) {
  const uid = { kmOrga: 'u_kmorga', kmOrgaAlt: 'u_kmorga_alt', slA: 'u_sl_a', vsA: 'u_vs_a', mfA: 'u_mf_a', legMfA: 'u_legmf_a', legVvA: 'u_legvv_a', multi: 'u_multi', onlyB: 'u_only_b', noRoles: 'u_noroles' }[u];
  add(`C9-${u}`, 'app', 'C', 'Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen', u, A, db => getDoc(doc(db, `user_permissions/${uid}`)));
}
add('C10', 'app', 'C', 'Admin: eigenes Dokument lesen (admin@ ohne Dokument)', 'admin', A, db => getDoc(doc(db, 'user_permissions/u_admin')));
add('C11', 'app', 'C', 'Profil (notificationSettings) im eigenen Dokument ändern', 'noRoles', A,
  db => updateDoc(doc(db, 'user_permissions/u_noroles'), { notificationSettings: { a: true }, updatedAt: new Date() }));
add('C12', 'app', 'C', 'Profil-Felder im eigenen Dokument ändern (displayName, plz, ...)', 'noRoles', A,
  db => updateDoc(doc(db, 'user_permissions/u_noroles'), { displayName: 'N', lastName: 'L', verein: 'V', kreisverband: 'K', strasse: 's', plz: '1', wohnort: 'o', updatedAt: new Date() }));
add('C13', 'app', 'C', 'notification-service.savePreferences: Feld notificationPreferences (Rules kennen nur notificationSettings)', 'slA', A,
  db => updateDoc(doc(db, 'user_permissions/u_sl_a'), { notificationPreferences: { emailGroupInvites: true }, updatedAt: new Date() }), { vorbestehend: true });

// ------------------------------------------------------------------ D (audit_logs, login_events)
const auditEntry = (uid, extra = {}) => ({
  timestamp: serverTimestamp(), userId: uid, userName: 'Test', action: 'create', entityType: 'score',
  entityId: 'shA1-2', details: { description: 'Ergebnis erfasst', after: { shooterName: 'Anna', totalRinge: 285 } },
  leagueId: 'lg1', leagueName: 'Liga 1', teamId: 'tA', teamName: 'A 1', shooterId: 'shA1', shooterName: 'Anna Alpha', ...extra,
});
add('D1', 'sec', 'D', 'nicht angemeldet schreibt audit_logs', 'anon', D, db => addDoc(collection(db, 'audit_logs'), auditEntry('system')));
add('D2', 'sec', 'D', 'Angemeldeter schreibt Audit-Eintrag mit eigener userId', 'slA', A, db => addDoc(collection(db, 'audit_logs'), auditEntry('u_sl_a')));
add('D3', 'sec', 'D', 'Angemeldeter schreibt Audit-Eintrag mit fremder userId', 'slA', D, db => addDoc(collection(db, 'audit_logs'), auditEntry('u_vs_a')));
add('D4', 'sec', 'D', 'Audit-Eintrag mit Fremdfeld', 'slA', D, db => addDoc(collection(db, 'audit_logs'), auditEntry('u_sl_a', { evil: 'x' })));
add('D5', 'sec', 'D', 'Audit-Eintrag mit ungültiger action', 'slA', D, db => addDoc(collection(db, 'audit_logs'), auditEntry('u_sl_a', { action: 'hack' })));
add('D6', 'sec', 'D', 'Audit-Eintrag mit gefälschtem Zeitstempel', 'slA', D, db => addDoc(collection(db, 'audit_logs'), auditEntry('u_sl_a', { timestamp: Timestamp.fromDate(new Date('2020-01-01')) })));
add('D7', 'sec', 'D', 'Admin ändert Audit-Eintrag', 'admin', D, db => updateDoc(doc(db, 'audit_logs/au1'), { action: 'x' }));
add('D8', 'sec', 'D', 'Admin liest audit_logs', 'admin', A, db => getDoc(doc(db, 'audit_logs/au1')));
add('D9', 'sec', 'D', 'Sportleiter liest audit_logs', 'slA', D, db => getDoc(doc(db, 'audit_logs/au1')));
const loginEvent = (extra = {}) => ({ type: 'failed', email: 'x@test.de', timestamp: Timestamp.now(), errorCode: 'auth/wrong-password', userAgent: 'Mozilla/5.0 Test', ...extra });
add('D10', 'sec', 'D', 'login_events: gültiger Eintrag ohne Login (fehlgeschlagener Login)', 'anon', A, db => addDoc(collection(db, 'login_events'), loginEvent()));
add('D11', 'sec', 'D', 'login_events mit Fremdfeld', 'anon', D, db => addDoc(collection(db, 'login_events'), loginEvent({ foo: 'bar' })));
add('D12', 'sec', 'D', 'login_events mit zu langer E-Mail (300 Zeichen)', 'anon', D, db => addDoc(collection(db, 'login_events'), loginEvent({ email: 'a'.repeat(300) })));
add('D13', 'sec', 'D', 'login_events mit zu langem userAgent (500 Zeichen)', 'anon', D, db => addDoc(collection(db, 'login_events'), loginEvent({ userAgent: 'u'.repeat(500) })));
add('D14', 'sec', 'D', 'login_events mit ungültigem type', 'anon', D, db => addDoc(collection(db, 'login_events'), loginEvent({ type: 'hack' })));
add('D15', 'sec', 'D', 'login_events lesen: Sportleiter', 'slA', D, db => getDoc(doc(db, 'login_events/le1')));
add('D16', 'sec', 'D', 'login_events ändern: Admin', 'admin', D, db => updateDoc(doc(db, 'login_events/le1'), { type: 'x' }));
// App-Pfade D
for (const u of ['slA', 'mfA', 'vsA', 'legMfA', 'legVvA', 'multi', 'kmOrga']) {
  const uid = { slA: 'u_sl_a', mfA: 'u_mf_a', vsA: 'u_vs_a', legMfA: 'u_legmf_a', legVvA: 'u_legvv_a', multi: 'u_multi', kmOrga: 'u_kmorga' }[u];
  add(`D20-${u}`, 'app', 'D', 'Ergebnis erfassen: auditLogService.logAction (userId = user.uid, Felder wie audit-service.ts)', u, A,
    db => addDoc(collection(db, 'audit_logs'), auditEntry(uid, { entityId: 'shA1-3' })));
}
add('D21', 'app', 'D', 'Admin: news-service schreibt Audit mit userId = E-Mail des Autors', 'admin', A,
  db => addDoc(collection(db, 'audit_logs'), {
    timestamp: serverTimestamp(), userId: 'admin@rwk-einbeck.de', userName: 'Admin', action: 'create', entityType: 'news_article', entityId: 'n1',
    details: { description: 'News-Artikel erstellt', after: { title: 't' } },
  }));
add('D22', 'app', 'D', 'Audit ohne Metadaten (nur Pflichtfelder, userId = uid)', 'slA', A,
  db => addDoc(collection(db, 'audit_logs'), { timestamp: serverTimestamp(), userId: 'u_sl_a', userName: 'x', action: 'update', entityType: 'team', entityId: 't1', details: {} }));
add('D23', 'app', 'D', 'login/page.tsx: logLoginEvent("success") nach Anmeldung, errorCode null', 'noRoles', A,
  db => addDoc(collection(db, 'login_events'), { type: 'success', email: 'norole@test.de', timestamp: Timestamp.now(), errorCode: null, userAgent: 'Mozilla/5.0 (Windows NT 10.0) Test'.substring(0, 100) }));
add('D24', 'app', 'D', 'login/page.tsx: logLoginEvent("blocked") nicht angemeldet, userAgent null (SSR)', 'anon', A,
  db => addDoc(collection(db, 'login_events'), { type: 'blocked', email: 'x@test.de', timestamp: Timestamp.now(), errorCode: 'auth/too-many-requests', userAgent: null }));

// ------------------------------------------------------------------ F (rwk_scores_*)
// UID wird vor jeder Operation auf den angemeldeten Nutzer gesetzt (siehe wrap unten)
let UID = null;
const score = (clubId = 'A', team = 'tA', extra = {}) => ({
  seasonId: 's1', seasonName: 'RWK 2026', leagueId: 'lg1', leagueName: 'Liga 1', leagueType: 'KK', teamId: team, teamName: 'x', clubId,
  shooterId: 'shA1', shooterName: 'Anna Alpha', shooterGender: 'female', durchgang: 2, totalRinge: 285, scoreInputType: 'regular',
  competitionYear: 2026, enteredByUserId: UID, enteredByUserName: 'n', entryTimestamp: serverTimestamp(), meldendeTeamId: 'tA', ...extra,
});
add('F1', 'sec', 'F', 'Anlegen in rwk_scores_test123', 'slA', D, db => addDoc(collection(db, 'rwk_scores_test123'), score()));
add('F1b', 'sec', 'F', 'Anlegen in rwk_scores_evil (Admin)', 'admin', D, db => addDoc(collection(db, 'rwk_scores_evil'), score()));
add('F1c', 'sec', 'F', 'Anlegen in rwk_scores_2026_XYZ', 'slA', D, db => addDoc(collection(db, 'rwk_scores_2026_XYZ'), score()));
for (const [suf] of [['KK'], ['LD'], ['KKP']]) {
  add(`F2-${suf}`, 'sec', 'F', `Ergebnis in rwk_scores_2026_${suf} für eigenen Verein`, 'slA', A, db => addDoc(collection(db, `rwk_scores_2026_${suf}`), score()));
}
add('F3', 'sec', 'F', 'Ergebnis in rwk_scores_2026_KK für Mannschaft eines FREMDEN Vereins (Gegner in der Liga). Checkliste: Nein; App braucht Ja (siehe Bericht)', 'slA', A,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('B', 'tB')), { docSoll: D });
add('F13', 'sec', 'F', 'Sportleiter A trägt in Liga lg2 ein, in der Verein A keine Mannschaft hat (eigene Mannschaft tA liegt in lg1)', 'slA', D,
  db => addDoc(collection(db, 'rwk_scores_2026_LD'), score('B', 'tB2', { leagueId: 'lg2', leagueType: 'LP' })));
add('F14', 'sec', 'F', 'Sportleiter A gibt fremde Mannschaft als eigene aus (meldendeTeamId = tB2 von Verein B)', 'slA', D,
  db => addDoc(collection(db, 'rwk_scores_2026_LD'), score('C', 'tC2', { leagueId: 'lg2', leagueType: 'LP', meldendeTeamId: 'tB2' })));
add('F15', 'sec', 'F', 'Ergebnis ohne meldendeTeamId (Vereinsnutzer)', 'slA', D,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('A', 'tA', { meldendeTeamId: null })));
add('F16', 'sec', 'F', 'Ergebnis mit gefälschtem enteredByUserId', 'slA', D,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('A', 'tA', { enteredByUserId: 'u_admin' })));
add('F17', 'sec', 'F', 'Ergebnis: Liga im Ergebnis passt nicht zur Mannschaft', 'slA', D,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('A', 'tA', { leagueId: 'lg2', meldendeTeamId: 'tA' })));
add('F18', 'sec', 'F', 'Ergebnis: Verein im Ergebnis passt nicht zur Mannschaft', 'slA', D,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('B', 'tA')));
add('F19', 'sec', 'F', 'Ergebnis für nicht vorhandene Mannschaft', 'slA', D,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('A', 'gibtsNicht')));
add('F20', 'app', 'F', 'Sportleiter nur B trägt in lg1 für Verein A ein (eigene Mannschaft tB in lg1)', 'onlyB', A,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('A', 'tA', { meldendeTeamId: 'tB' })));
add('F21', 'app', 'F', 'Admin ohne meldendeTeamId', 'admin', A,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('A', 'tA', { meldendeTeamId: null })));
add('F22', 'app', 'F', 'KM-Orga trägt in fremder Liga ohne eigene Mannschaft ein (stimmiges Ergebnis)', 'kmOrga', A,
  db => addDoc(collection(db, 'rwk_scores_2026_LD'), score('B', 'tB2', { leagueId: 'lg2', leagueType: 'LP', meldendeTeamId: null })));
add('F23', 'sec', 'F', 'KM-Orga mit gefälschtem enteredByUserId', 'kmOrga', D,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('A', 'tA', { enteredByUserId: 'u_sl_a' })));
add('F24', 'sec', 'F', 'KM-Orga: Verein im Ergebnis passt nicht zur Mannschaft', 'kmOrga', D,
  db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('B', 'tA')));
add('F4', 'sec', 'F', 'Ergebnis ohne Rolle (angemeldet)', 'noRoles', D, db => addDoc(collection(db, 'rwk_scores_2026_KK'), score()));
add('F5', 'sec', 'F', 'Ergebnis mit 601 Ringen', 'slA', D, db => addDoc(collection(db, 'rwk_scores_2026_KK'), score('A', 'tA', { totalRinge: 601 })));
add('F6', 'sec', 'F', 'Ergebnis nicht angemeldet', 'anon', D, db => addDoc(collection(db, 'rwk_scores_2026_KK'), score()));
add('F7', 'sec', 'F', 'Sportleiter ändert Ergebnis (update)', 'slA', D, db => updateDoc(doc(db, 'rwk_scores_2026_KK/sc1'), { totalRinge: 300 }));
add('F8', 'sec', 'F', 'Admin ändert Ergebnis (update)', 'admin', A, db => updateDoc(doc(db, 'rwk_scores_2026_KK/sc1'), { totalRinge: 290 }));
add('F9', 'sec', 'F', 'Lesen rwk_scores_2026_KK nicht angemeldet', 'anon', A, db => getDocs(query(collection(db, 'rwk_scores_2026_KK'), limit(5))));
add('F10', 'app', 'F', 'rwk-tabellen (Luftdruck, öffentlich): getSeasonSpecificScoresCollection(2026,"LD") ergibt seit 3.4.0 rwk_scores_2026_LD, Lesen nicht angemeldet', 'anon', A,
  db => getDocs(query(collection(db, 'rwk_scores_2026_LD'), limit(5))));
add('F10b', 'sec', 'F', 'rwk_scores_2026_UNKNOWN (gibt es nicht) ist nicht mehr zugelassen', 'slA', D, db => addDoc(collection(db, 'rwk_scores_2026_UNKNOWN'), score()));
add('F11', 'app', 'F', 'Lesen legacy rwk_scores nicht angemeldet', 'anon', A, db => getDocs(query(collection(db, 'rwk_scores'), limit(5))));
add('F12', 'sec', 'F', 'Lesen beliebiger Collection rwk_scores_evil nicht angemeldet', 'anon', D, db => getDocs(query(collection(db, 'rwk_scores_evil'), limit(5))));

// ------------------------------------------------------------------ App-Schreibpfade
// shared-results-complete.tsx handleFinalSave: Batch aus Score (Saison-Collection) + optional Auto-Schütze (set merge)
function ergebnisBatch(coll, withAutoShooter, clubId = 'A', team = 'tA') {
  return async db => {
    const batch = writeBatch(db);
    batch.set(doc(collection(db, coll)), score(clubId, team));
    if (withAutoShooter) {
      batch.set(doc(db, 'shooters', 'shNeu'), {
        name: 'Neu Schuetze', gender: 'unknown', createdAt: serverTimestamp(), createdBy: 'auto-from-scores',
        firstName: 'Neu', lastName: 'Schuetze',
      }, { merge: true });
    }
    await batch.commit();
  };
}
for (const u of ['admin', 'slA', 'mfA', 'vsA', 'legMfA', 'legVvA', 'multi', 'kmOrga']) {
  add(`E1-${u}`, 'app', 'App', 'Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden', u, A, ergebnisBatch('rwk_scores_2026_KK', false));
  add(`E2-${u}`, 'app', 'App', 'Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId)', u, A, ergebnisBatch('rwk_scores_2026_LD', true));
}
add('E3', 'app', 'App', 'Ergebnisse erfassen als Sportleiter A für Gegner-Mannschaft B (Liga-Spieltag)', 'slA', A, ergebnisBatch('rwk_scores_2026_KKP', false, 'B', 'tB'));
add('E4', 'app', 'App', 'Ergebnisse erfassen: Batch mit 10 Scores (ein Commit)', 'mfA', A, async db => {
  const batch = writeBatch(db);
  for (let i = 0; i < 10; i++) batch.set(doc(collection(db, 'rwk_scores_2026_KK')), score('A', 'tA', { durchgang: 1 + (i % 5), shooterId: `x${i}` }));
  await batch.commit();
});
add('E10', 'app', 'App', 'Ergebnisse erfassen: ganzer Durchgang einer Liga, 9 Mannschaften x 3 Schützen in einem Batch', 'slA', A, async db => {
  const batch = writeBatch(db);
  const teams = ['tA', ...Array.from({ length: 8 }, (_, i) => `tL${i}`)];
  for (const t of teams) {
    const club = t === 'tA' ? 'A' : `V${t.slice(2)}`;
    for (let k = 0; k < 3; k++) batch.set(doc(collection(db, 'rwk_scores_2026_KK')), score(club, t, { shooterId: `${t}_s${k}` }));
  }
  await batch.commit();
});
add('E5', 'app', 'App', 'Ergebnisse erfassen: Team ohne clubId (clubId "" im Score)', 'slA', A, ergebnisBatch('rwk_scores_2026_KK', false, '', 'tOhne'));
add('E6', 'app', 'App', 'Auto-Schütze mit beliebigem Zusatzfeld (Missbrauch)', 'slA', D, async db => {
  await setDoc(doc(db, 'shooters', 'shNeu2'), { name: 'x', gender: 'unknown', createdAt: serverTimestamp(), createdBy: 'auto-from-scores', clubId: 'B', kmStartrechte: { KK: true } }, { merge: true });
});
add('E7', 'app', 'App', 'Auto-Schütze: bestehenden Schützen per set(merge) überschreiben (Name ändern)', 'slA', D, async db => {
  await setDoc(doc(db, 'shooters', 'shB1'), { name: 'Hijack', gender: 'unknown', createdAt: serverTimestamp(), createdBy: 'auto-from-scores' }, { merge: true });
});
add('E8', 'app', 'App', 'league_updates: addDoc nach dem Speichern (Sportleiter)', 'slA', A,
  db => addDoc(collection(db, 'league_updates'), { leagueId: 'lg1', leagueName: 'Liga 1', leagueType: 'KK', competitionYear: 2026, timestamp: serverTimestamp(), action: 'results_added' }));
add('E9', 'app', 'App', 'league_updates: updateDoc timestamp (Mannschaftsführer)', 'mfA', A,
  db => updateDoc(doc(db, 'league_updates/lu1'), { timestamp: serverTimestamp() }));

// verein/mannschaften/page.tsx (UI-Sperre: nur SPORTLEITER, Admin)
const teamNeu = () => ({
  name: 'A 2', clubId: 'A', seasonId: 's1', competitionYear: 2026, leagueId: null, leagueType: 'KK', shooterIds: ['shA2'],
  captainName: 'Kapitän', captainEmail: 'k@test.de', captainPhone: '123', outOfCompetition: false, outOfCompetitionReason: '',
});
for (const u of ['slA', 'multi', 'admin']) {
  add(`V1-${u}`, 'app', 'App', 'verein/mannschaften: neue Mannschaft + Schütze teamIds arrayUnion in einem Batch', u, A, async db => {
    const batch = writeBatch(db);
    const ref = doc(collection(db, 'rwk_teams'));
    batch.set(ref, teamNeu());
    batch.update(doc(db, 'shooters/shA2'), { teamIds: arrayUnion(ref.id) });
    await batch.commit();
  });
  add(`V2-${u}`, 'app', 'App', 'verein/mannschaften: Mannschaft bearbeiten (shooterIds arrayUnion/arrayRemove) + Schützen teamIds', u, A, async db => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'rwk_teams/tA'), { name: 'A 1 neu', captainName: 'x', shooterIds: arrayUnion('shA2') });
    batch.update(doc(db, 'rwk_teams/tA'), { shooterIds: arrayRemove('shA1') });
    batch.update(doc(db, 'shooters/shA2'), { teamIds: arrayUnion('tA') });
    batch.update(doc(db, 'shooters/shA1'), { teamIds: arrayRemove('tA') });
    await batch.commit();
  });
  add(`V3-${u}`, 'app', 'App', 'verein/mannschaften: Mannschaft löschen + Schützen teamIds arrayRemove (Batch)', u, A, async db => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'rwk_teams/tA'));
    batch.update(doc(db, 'shooters/shA1'), { teamIds: arrayRemove('tA') });
    await batch.commit();
  });
  add(`V4-${u}`, 'app', 'App', 'verein/mannschaften: nur Kontaktdaten (laufende Saison)', u, A,
    db => updateDoc(doc(db, 'rwk_teams/tA'), { captainName: 'K', captainEmail: 'k@t.de', captainPhone: '1' }));
}
add('V5', 'app', 'App', 'verein/mannschaften: Gastschütze (clubId B, kmClubId A) per teamIds zuordnen', 'slA', A, async db => {
  const batch = writeBatch(db);
  batch.update(doc(db, 'rwk_teams/tA'), { shooterIds: arrayUnion('shKm') });
  batch.update(doc(db, 'shooters/shKm'), { teamIds: arrayUnion('tA') });
  await batch.commit();
});
add('V6', 'app', 'App', 'Vereinsdaten (VereinsdatenCard): Sportleiter A ändert clubs/A', 'slA', A, db => updateDoc(doc(db, 'clubs/A'), { standkapazitaet: 10, anfahrtLink: 'https://x' }));

// mitglieder/import/page.tsx
const importUpdate = () => ({
  updatedAt: new Date(), source: 'mitcom_import', gender: 'female', birthYear: 1985, mitgliedsnummer: '1001', email: 'a@t.de', telefon: '123',
  firstName: 'Anna', lastName: 'Alpha', name: 'Anna Alpha',
});
const importCreate = (clubId) => ({
  firstName: 'Neu', lastName: 'Mitglied', name: 'Neu Mitglied', clubId, isActive: true, gender: 'male', birthYear: 1990, mitgliedsnummer: '9', email: 'n@t.de', telefon: '5',
  createdAt: new Date(), importedAt: new Date(), source: 'mitcom_import', teamIds: [],
});
for (const u of ['slA', 'vsA', 'kmOrga', 'admin']) {
  add(`M1-${u}`, 'app', 'App', 'mitglieder/import: Schütze aktualisieren (updateDoc, Felder wie Code)', u, A, db => updateDoc(doc(db, 'shooters/shA1'), importUpdate()));
  add(`M2-${u}`, 'app', 'App', 'mitglieder/import: Schütze neu anlegen (setDoc, clubId A)', u, A, db => setDoc(doc(collection(db, 'shooters')), importCreate('A')));
}
add('M3', 'app', 'App', 'mitglieder/import (Legacy-Vereinsvertreter A): aktualisieren', 'legVvA', A, db => updateDoc(doc(db, 'shooters/shA1'), importUpdate()));
add('M4', 'app', 'App', 'mitglieder/import (Legacy-Vereinsvertreter A): neu anlegen', 'legVvA', A, db => setDoc(doc(collection(db, 'shooters')), importCreate('A')));
add('M5', 'app', 'App', 'admin/mitglieder-import: Batch set(merge) mit fester ID + update, Admin', 'admin', A, async db => {
  const batch = writeBatch(db);
  batch.set(doc(db, 'shooters', 'mitcom_A_77'), { ...importCreate('A'), source: 'mitcom_import_admin' }, { merge: true });
  batch.update(doc(db, 'shooters/shA1'), { ...importUpdate(), source: 'mitcom_import_admin' });
  await batch.commit();
});
add('M6', 'app', 'App', 'mitglieder/import: Sportleiter A importiert Mitglied mit clubId B (Missbrauch)', 'slA', D, db => setDoc(doc(collection(db, 'shooters')), importCreate('B')));
add('M7', 'app', 'App', 'mitglieder/import: Sportleiter A überschreibt Schütze B per updateDoc', 'slA', D, db => updateDoc(doc(db, 'shooters/shB1'), importUpdate()));

// Admin-Seiten (Admin-Konto admin@): Schützen, Teams, Ersatzschütze, Umstrukturierung
add('AD1', 'app', 'App', 'admin/shooters: Schütze anlegen (volle Felder inkl. kmStartrechte)', 'admin', A,
  db => setDoc(doc(collection(db, 'shooters')), { name: 'N N', firstName: 'N', lastName: 'N', clubId: 'A', rwkClubId: 'A', kmClubId: 'A', kmStartrechte: { KK: true }, gender: 'male', teamIds: [], createdAt: new Date() }));
add('AD2', 'app', 'App', 'admin/shooters: Schütze ändern inkl. clubId', 'admin', A, db => updateDoc(doc(db, 'shooters/shA1'), { clubId: 'B', kmStartrechte: { KK: false } }));
add('AD3', 'app', 'App', 'SubstitutionDialog (Admin): Batch team_substitutions + rwk_teams + shooters + Übertragungs-Score in Saison-Collection', 'admin', A, async db => {
  const batch = writeBatch(db);
  batch.set(doc(db, 'rwk_scores_2026_KK', 'transfer_tA_sc1'), { shooterId: 'shA2', teamId: 'tA', leagueId: 'lg1', totalRinge: 270, durchgang: 1, competitionYear: 2026, transferredAt: serverTimestamp(), scoreInputType: 'transferred' });
  batch.set(doc(collection(db, 'team_substitutions')), { teamId: 'tA', substitutionDate: serverTimestamp() });
  batch.update(doc(db, 'rwk_teams/tA'), { shooterIds: arrayUnion('shA2') });
  batch.update(doc(db, 'shooters/shA1'), { teamIds: arrayRemove('tA') });
  batch.update(doc(db, 'shooters/shA2'), { teamIds: arrayUnion('tA') });
  await batch.commit();
});
add('AD4', 'app', 'App', 'Sportleiter schreibt team_substitutions (Rules: nur Admin, unverändert)', 'slA', D,
  db => addDoc(collection(db, 'team_substitutions'), { teamId: 'tA' }), { vorbestehend: true });
