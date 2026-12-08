# Ergebnis Rules-Tests

| ID | Bereich | Nutzer | Test | aktuell | Kandidat | Soll | OK |
|---|---|---|---|---|---|---|---|
| A1 | A | Legacy mannschaftsfuehrer clubId A | Legacy-MF A ändert rwk_teams von Verein B | ja | NEIN | NEIN | ok |
| A2 | A | Legacy mannschaftsfuehrer clubId A | Legacy-MF A ändert rwk_teams von Verein A | ja | ja | ja | ok |
| A3 | A | Mannschaftsführer A (clubRoles) | MF A (clubRoles) ändert km_meldungen Verein A | NEIN | NEIN | NEIN | ok |
| A3b | A | Legacy mannschaftsfuehrer clubId A | Legacy-MF A ändert km_meldungen Verein A | ja | NEIN | NEIN | ok |
| A3c | A | Legacy vereinsvertreter clubId A | Legacy-Vereinsvertreter A ändert km_meldungen A (Legacy dort entfernt; Client schreibt km_meldungen nicht) | ja | NEIN | NEIN | ok |
| A3d | A | Legacy mannschaftsfuehrer clubId A | Legacy-MF A ändert km_meldungen Verein B | ja | NEIN | NEIN | ok |
| A4 | A | Legacy mannschaftsfuehrer clubId A | Legacy-MF A ändert Verein B (clubs/B) | ja | NEIN | NEIN | ok |
| A5 | A | Legacy mannschaftsfuehrer clubId A | Legacy-MF A liest clubs/B/members/m1 (IBAN) | ja | NEIN | NEIN | ok |
| A6 | A | Legacy mannschaftsfuehrer clubId A | Legacy-MF A löscht rwk_teams von Verein B | ja | NEIN | NEIN | ok |
| A7 | A | Sportleiter A | Sportleiter A ändert km_meldungen A | ja | ja | ja | ok |
| A8 | A | Vorstand A | Vorstand A ändert km_meldungen A | ja | ja | ja | ok |
| A9 | A | KM-Orga (kvRoles) | KM-Orga ändert km_meldungen B | ja | ja | ja | ok |
| A10 | A | Mehrfachverein (SL A, MF B) | Mehrfachverein (MF in B) ändert km_meldungen B | NEIN | NEIN | NEIN | ok |
| A11 | A | Sportleiter nur B | Sportleiter nur B ändert rwk_teams von A | NEIN | NEIN | NEIN | ok |
| A12 | A | Legacy vereinsvertreter clubId A | Legacy-Vereinsvertreter A ändert clubs/A (VereinsdatenCard) | ja | ja | ja | ok |
| A13 | A | Legacy vereinsvertreter clubId A | Legacy-Vereinsvertreter A ändert clubs/B | NEIN | NEIN | NEIN | ok |
| A14 | A | Legacy mannschaftsfuehrer clubId A | Legacy-MF A liest clubs/A/members/m1 (eigener Verein) | ja | ja | ja | ok |
| B1 | B | Sportleiter A | Sportleiter A ändert Schütze A (teamIds, erlaubtes Feld) | ja | ja | ja | ok |
| B2 | B | Sportleiter A | Sportleiter A ändert Schütze von Verein B | ja | NEIN | NEIN | ok |
| B3 | B | Sportleiter A | Sportleiter A ändert clubId eines Schützen A -> B | ja | NEIN | NEIN | ok |
| B4 | B | Admin (admin@, email_verified) | Admin ändert beliebigen Schützen (B) | ja | ja | ja | ok |
| B5 | B | KM-Orga (kvRoles) | KM-Orga ändert beliebigen Schützen (B, inkl. clubId) | ja | ja | ja | ok |
| B5b | B | KM-Orga (Altform kvRole) | KM-Orga (Altform kvRole) ändert Schützen B | ja | ja | ja | ok |
| B6 | B | Sportleiter A | Sportleiter A ändert Schütze A mit nicht erlaubtem Feld (kmStartrechte) | ja | NEIN | NEIN | ok |
| B6b | B | Sportleiter A | Sportleiter A setzt kmClubId eines eigenen Schützen | ja | NEIN | NEIN | ok |
| B7 | B | angemeldet ohne Rollen | angemeldet ohne Rollen ändert Schütze A | NEIN | NEIN | NEIN | ok |
| B8 | B | nicht angemeldet | nicht angemeldet ändert Schütze A | NEIN | NEIN | NEIN | ok |
| B9 | B | Sportleiter nur B | Sportleiter nur B ändert Schütze A | ja | NEIN | NEIN | ok |
| B10 | B | Sportleiter A | Sportleiter A legt Schütze mit clubId A an | ja | ja | ja | ok |
| B11 | B | Sportleiter A | Sportleiter A legt Schütze mit clubId B an | ja | NEIN | NEIN | ok |
| B12 | B | angemeldet ohne Rollen | angemeldet ohne Rollen legt Schütze an | NEIN | NEIN | NEIN | ok |
| B13 | B | Sportleiter A | Sportleiter A legt Schütze OHNE clubId an (beliebige Felder) | ja | NEIN | NEIN | ok |
| B14 | B | Sportleiter A | Sportleiter A löscht Schütze A | NEIN | NEIN | NEIN | ok |
| B15 | B | Admin (admin@, email_verified) | Admin löscht Schütze A (Rules: nur Admin-SDK) | NEIN | NEIN | NEIN | ok |
| B16 | B | nicht angemeldet | anonym liest Schütze (Stufe 1: bleibt öffentlich) | ja | ja | ja | ok |
| B17 | B | Mannschaftsführer A (clubRoles) | Mannschaftsführer A (clubRoles) ändert Schütze A (teamIds) | ja | ja | ja | ok |
| B18 | B | Vorstand A | Vorstand A ändert Schütze A (teamIds) | ja | ja | ja | ok |
| B19 | B | Legacy mannschaftsfuehrer clubId A | Legacy-MF A ändert Schütze B | ja | NEIN | NEIN | ok |
| B20 | B | Legacy mannschaftsfuehrer clubId A | Legacy-MF A ändert Schütze A | ja | ja | ja | ok |
| B21 | B | Legacy vereinsvertreter clubId A | Legacy-Vereinsvertreter A ändert Schütze A | ja | ja | ja | ok |
| B22 | B | Mehrfachverein (SL A, MF B) | Mehrfachverein (SL A, MF B) ändert Schütze B (als MF) | ja | ja | ja | ok |
| B23 | B | Sportleiter A | Sportleiter A ändert Gastschützen (clubId B, kmClubId A), teamIds | ja | ja | ja | ok |
| B24 | B | Sportleiter nur B | Sportleiter B ändert Gastschützen (clubId B, kmClubId A): Hauptverein | ja | ja | ja | ok |
| B25 | B | Sportleiter A | Sportleiter A ändert Altschützen ohne clubId, kmClubId A | ja | ja | ja | ok |
| C1 | C | nicht angemeldet | nicht angemeldet liest user_permissions/{uid} | ja | NEIN | NEIN | ok |
| C2 | C | nicht angemeldet | nicht angemeldet listet Collection user_permissions | ja | NEIN | NEIN | ok |
| C3 | C | Sportleiter A | Nutzer liest eigenes Dokument | ja | ja | ja | ok |
| C4 | C | Sportleiter A | Nutzer liest fremdes Dokument | ja | NEIN | NEIN | ok |
| C5 | C | Admin (admin@, email_verified) | Admin liest Collection user_permissions (Benutzerverwaltung, E-Mail-System) | ja | ja | ja | ok |
| C5b | C | Admin (admin@, email_verified) | Admin liest fremdes Dokument | ja | ja | ja | ok |
| C6 | C | Sportleiter A | Nutzer ändert eigene clubRoles | NEIN | NEIN | NEIN | ok |
| C6b | C | Sportleiter A | Nutzer setzt eigene platformRole SUPER_ADMIN | NEIN | NEIN | NEIN | ok |
| C6c | C | angemeldet ohne Rollen | Nutzer ohne Rollen setzt role=superadmin | NEIN | NEIN | NEIN | ok |
| C7 | C | KM-Orga (kvRoles) | KM-Orga liest fremdes Dokument (im Kandidat bewusst nicht erlaubt, kein Client-Bedarf) | ja | NEIN | NEIN | ok |
| C8 | C | angemeldet ohne Rollen | Nutzer ohne Rollen listet Collection | ja | NEIN | NEIN | ok |
| C9-kmOrga | C | KM-Orga (kvRoles) | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-kmOrgaAlt | C | KM-Orga (Altform kvRole) | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-slA | C | Sportleiter A | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-vsA | C | Vorstand A | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-mfA | C | Mannschaftsführer A (clubRoles) | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-legMfA | C | Legacy mannschaftsfuehrer clubId A | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-legVvA | C | Legacy vereinsvertreter clubId A | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-multi | C | Mehrfachverein (SL A, MF B) | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-onlyB | C | Sportleiter nur B | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C9-noRoles | C | angemeldet ohne Rollen | Login/AuthProvider/ClubContext: eigenes user_permissions-Dokument lesen | ja | ja | ja | ok |
| C10 | C | Admin (admin@, email_verified) | Admin: eigenes Dokument lesen (admin@ ohne Dokument) | ja | ja | ja | ok |
| C11 | C | angemeldet ohne Rollen | Profil (notificationSettings) im eigenen Dokument ändern | ja | ja | ja | ok |
| C12 | C | angemeldet ohne Rollen | Profil-Felder im eigenen Dokument ändern (displayName, plz, ...) | ja | ja | ja | ok |
| C13 | C | Sportleiter A | notification-service.savePreferences: Feld notificationPreferences (Rules kennen nur notificationSettings) | NEIN | NEIN | ja | ok |
| D1 | D | nicht angemeldet | nicht angemeldet schreibt audit_logs | ja | NEIN | NEIN | ok |
| D2 | D | Sportleiter A | Angemeldeter schreibt Audit-Eintrag mit eigener userId | ja | ja | ja | ok |
| D3 | D | Sportleiter A | Angemeldeter schreibt Audit-Eintrag mit fremder userId | ja | NEIN | NEIN | ok |
| D4 | D | Sportleiter A | Audit-Eintrag mit Fremdfeld | ja | NEIN | NEIN | ok |
| D5 | D | Sportleiter A | Audit-Eintrag mit ungültiger action | ja | NEIN | NEIN | ok |
| D6 | D | Sportleiter A | Audit-Eintrag mit gefälschtem Zeitstempel | ja | NEIN | NEIN | ok |
| D7 | D | Admin (admin@, email_verified) | Admin ändert Audit-Eintrag | NEIN | NEIN | NEIN | ok |
| D8 | D | Admin (admin@, email_verified) | Admin liest audit_logs | ja | ja | ja | ok |
| D9 | D | Sportleiter A | Sportleiter liest audit_logs | NEIN | NEIN | NEIN | ok |
| D10 | D | nicht angemeldet | login_events: gültiger Eintrag ohne Login (fehlgeschlagener Login) | ja | ja | ja | ok |
| D11 | D | nicht angemeldet | login_events mit Fremdfeld | ja | NEIN | NEIN | ok |
| D12 | D | nicht angemeldet | login_events mit zu langer E-Mail (300 Zeichen) | ja | NEIN | NEIN | ok |
| D13 | D | nicht angemeldet | login_events mit zu langem userAgent (500 Zeichen) | ja | NEIN | NEIN | ok |
| D14 | D | nicht angemeldet | login_events mit ungültigem type | ja | NEIN | NEIN | ok |
| D15 | D | Sportleiter A | login_events lesen: Sportleiter | NEIN | NEIN | NEIN | ok |
| D16 | D | Admin (admin@, email_verified) | login_events ändern: Admin | NEIN | NEIN | NEIN | ok |
| D20-slA | D | Sportleiter A | Ergebnis erfassen: auditLogService.logAction (userId = user.uid, Felder wie audit-service.ts) | ja | ja | ja | ok |
| D20-mfA | D | Mannschaftsführer A (clubRoles) | Ergebnis erfassen: auditLogService.logAction (userId = user.uid, Felder wie audit-service.ts) | ja | ja | ja | ok |
| D20-vsA | D | Vorstand A | Ergebnis erfassen: auditLogService.logAction (userId = user.uid, Felder wie audit-service.ts) | ja | ja | ja | ok |
| D20-legMfA | D | Legacy mannschaftsfuehrer clubId A | Ergebnis erfassen: auditLogService.logAction (userId = user.uid, Felder wie audit-service.ts) | ja | ja | ja | ok |
| D20-legVvA | D | Legacy vereinsvertreter clubId A | Ergebnis erfassen: auditLogService.logAction (userId = user.uid, Felder wie audit-service.ts) | ja | ja | ja | ok |
| D20-multi | D | Mehrfachverein (SL A, MF B) | Ergebnis erfassen: auditLogService.logAction (userId = user.uid, Felder wie audit-service.ts) | ja | ja | ja | ok |
| D20-kmOrga | D | KM-Orga (kvRoles) | Ergebnis erfassen: auditLogService.logAction (userId = user.uid, Felder wie audit-service.ts) | ja | ja | ja | ok |
| D21 | D | Admin (admin@, email_verified) | Admin: news-service schreibt Audit mit userId = E-Mail des Autors | ja | ja | ja | ok |
| D22 | D | Sportleiter A | Audit ohne Metadaten (nur Pflichtfelder, userId = uid) | ja | ja | ja | ok |
| D23 | D | angemeldet ohne Rollen | login/page.tsx: logLoginEvent("success") nach Anmeldung, errorCode null | ja | ja | ja | ok |
| D24 | D | nicht angemeldet | login/page.tsx: logLoginEvent("blocked") nicht angemeldet, userAgent null (SSR) | ja | ja | ja | ok |
| F1 | F | Sportleiter A | Anlegen in rwk_scores_test123 | ja | NEIN | NEIN | ok |
| F1b | F | Admin (admin@, email_verified) | Anlegen in rwk_scores_evil (Admin) | ja | NEIN | NEIN | ok |
| F1c | F | Sportleiter A | Anlegen in rwk_scores_2026_XYZ | ja | NEIN | NEIN | ok |
| F2-KK | F | Sportleiter A | Ergebnis in rwk_scores_2026_KK für eigenen Verein | ja | ja | ja | ok |
| F2-LD | F | Sportleiter A | Ergebnis in rwk_scores_2026_LD für eigenen Verein | ja | ja | ja | ok |
| F2-KKP | F | Sportleiter A | Ergebnis in rwk_scores_2026_KKP für eigenen Verein | ja | ja | ja | ok |
| F3 | F | Sportleiter A | Ergebnis in rwk_scores_2026_KK für Mannschaft eines FREMDEN Vereins (Gegner in der Liga). Checkliste: Nein; App braucht Ja (siehe Bericht) | ja | ja | ja (Checkliste: NEIN) | ok |
| F13 | F | Sportleiter A | Sportleiter A trägt in Liga lg2 ein, in der Verein A keine Mannschaft hat (eigene Mannschaft tA liegt in lg1) | ja | NEIN | NEIN | ok |
| F14 | F | Sportleiter A | Sportleiter A gibt fremde Mannschaft als eigene aus (meldendeTeamId = tB2 von Verein B) | ja | NEIN | NEIN | ok |
| F15 | F | Sportleiter A | Ergebnis ohne meldendeTeamId (Vereinsnutzer) | ja | NEIN | NEIN | ok |
| F16 | F | Sportleiter A | Ergebnis mit gefälschtem enteredByUserId | ja | NEIN | NEIN | ok |
| F17 | F | Sportleiter A | Ergebnis: Liga im Ergebnis passt nicht zur Mannschaft | ja | NEIN | NEIN | ok |
| F18 | F | Sportleiter A | Ergebnis: Verein im Ergebnis passt nicht zur Mannschaft | ja | NEIN | NEIN | ok |
| F19 | F | Sportleiter A | Ergebnis für nicht vorhandene Mannschaft | ja | NEIN | NEIN | ok |
| F20 | F | Sportleiter nur B | Sportleiter nur B trägt in lg1 für Verein A ein (eigene Mannschaft tB in lg1) | ja | ja | ja | ok |
| F21 | F | Admin (admin@, email_verified) | Admin ohne meldendeTeamId | ja | ja | ja | ok |
| F22 | F | KM-Orga (kvRoles) | KM-Orga trägt in fremder Liga ohne eigene Mannschaft ein (stimmiges Ergebnis) | ja | ja | ja | ok |
| F23 | F | KM-Orga (kvRoles) | KM-Orga mit gefälschtem enteredByUserId | ja | NEIN | NEIN | ok |
| F24 | F | KM-Orga (kvRoles) | KM-Orga: Verein im Ergebnis passt nicht zur Mannschaft | ja | NEIN | NEIN | ok |
| F4 | F | angemeldet ohne Rollen | Ergebnis ohne Rolle (angemeldet) | NEIN | NEIN | NEIN | ok |
| F5 | F | Sportleiter A | Ergebnis mit 601 Ringen | NEIN | NEIN | NEIN | ok |
| F6 | F | nicht angemeldet | Ergebnis nicht angemeldet | NEIN | NEIN | NEIN | ok |
| F7 | F | Sportleiter A | Sportleiter ändert Ergebnis (update) | NEIN | NEIN | NEIN | ok |
| F8 | F | Admin (admin@, email_verified) | Admin ändert Ergebnis (update) | ja | ja | ja | ok |
| F9 | F | nicht angemeldet | Lesen rwk_scores_2026_KK nicht angemeldet | ja | ja | ja | ok |
| F10 | F | nicht angemeldet | rwk-tabellen (Luftdruck, öffentlich): getSeasonSpecificScoresCollection(2026,"LD") ergibt seit 3.4.0 rwk_scores_2026_LD, Lesen nicht angemeldet | ja | ja | ja | ok |
| F10b | F | Sportleiter A | rwk_scores_2026_UNKNOWN (gibt es nicht) ist nicht mehr zugelassen | ja | NEIN | NEIN | ok |
| F11 | F | nicht angemeldet | Lesen legacy rwk_scores nicht angemeldet | ja | ja | ja | ok |
| F12 | F | nicht angemeldet | Lesen beliebiger Collection rwk_scores_evil nicht angemeldet | ja | NEIN | NEIN | ok |
| E1-admin | App | Admin (admin@, email_verified) | Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden | ja | ja | ja | ok |
| E2-admin | App | Admin (admin@, email_verified) | Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId) | ja | ja | ja | ok |
| E1-slA | App | Sportleiter A | Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden | ja | ja | ja | ok |
| E2-slA | App | Sportleiter A | Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId) | ja | ja | ja | ok |
| E1-mfA | App | Mannschaftsführer A (clubRoles) | Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden | ja | ja | ja | ok |
| E2-mfA | App | Mannschaftsführer A (clubRoles) | Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId) | ja | ja | ja | ok |
| E1-vsA | App | Vorstand A | Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden | ja | ja | ja | ok |
| E2-vsA | App | Vorstand A | Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId) | ja | ja | ja | ok |
| E1-legMfA | App | Legacy mannschaftsfuehrer clubId A | Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden | ja | ja | ja | ok |
| E2-legMfA | App | Legacy mannschaftsfuehrer clubId A | Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId) | ja | ja | ja | ok |
| E1-legVvA | App | Legacy vereinsvertreter clubId A | Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden | ja | ja | ja | ok |
| E2-legVvA | App | Legacy vereinsvertreter clubId A | Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId) | ja | ja | ja | ok |
| E1-multi | App | Mehrfachverein (SL A, MF B) | Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden | ja | ja | ja | ok |
| E2-multi | App | Mehrfachverein (SL A, MF B) | Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId) | ja | ja | ja | ok |
| E1-kmOrga | App | KM-Orga (kvRoles) | Ergebnisse erfassen (shared-results): Batch Score rwk_scores_2026_KK, Schütze vorhanden | ja | ja | ja | ok |
| E2-kmOrga | App | KM-Orga (kvRoles) | Ergebnisse erfassen (shared-results): Batch Score + fehlender Schütze automatisch angelegt (ohne clubId) | ja | ja | ja | ok |
| E3 | App | Sportleiter A | Ergebnisse erfassen als Sportleiter A für Gegner-Mannschaft B (Liga-Spieltag) | ja | ja | ja | ok |
| E4 | App | Mannschaftsführer A (clubRoles) | Ergebnisse erfassen: Batch mit 10 Scores (ein Commit) | ja | ja | ja | ok |
| E10 | App | Sportleiter A | Ergebnisse erfassen: ganzer Durchgang einer Liga, 9 Mannschaften x 3 Schützen in einem Batch | ja | ja | ja | ok |
| E5 | App | Sportleiter A | Ergebnisse erfassen: Team ohne clubId (clubId "" im Score) | ja | ja | ja | ok |
| E6 | App | Sportleiter A | Auto-Schütze mit beliebigem Zusatzfeld (Missbrauch) | ja | NEIN | NEIN | ok |
| E7 | App | Sportleiter A | Auto-Schütze: bestehenden Schützen per set(merge) überschreiben (Name ändern) | ja | NEIN | NEIN | ok |
| E8 | App | Sportleiter A | league_updates: addDoc nach dem Speichern (Sportleiter) | ja | ja | ja | ok |
| E9 | App | Mannschaftsführer A (clubRoles) | league_updates: updateDoc timestamp (Mannschaftsführer) | ja | ja | ja | ok |
| V1-slA | App | Sportleiter A | verein/mannschaften: neue Mannschaft + Schütze teamIds arrayUnion in einem Batch | ja | ja | ja | ok |
| V2-slA | App | Sportleiter A | verein/mannschaften: Mannschaft bearbeiten (shooterIds arrayUnion/arrayRemove) + Schützen teamIds | ja | ja | ja | ok |
| V3-slA | App | Sportleiter A | verein/mannschaften: Mannschaft löschen + Schützen teamIds arrayRemove (Batch) | ja | ja | ja | ok |
| V4-slA | App | Sportleiter A | verein/mannschaften: nur Kontaktdaten (laufende Saison) | ja | ja | ja | ok |
| V1-multi | App | Mehrfachverein (SL A, MF B) | verein/mannschaften: neue Mannschaft + Schütze teamIds arrayUnion in einem Batch | ja | ja | ja | ok |
| V2-multi | App | Mehrfachverein (SL A, MF B) | verein/mannschaften: Mannschaft bearbeiten (shooterIds arrayUnion/arrayRemove) + Schützen teamIds | ja | ja | ja | ok |
| V3-multi | App | Mehrfachverein (SL A, MF B) | verein/mannschaften: Mannschaft löschen + Schützen teamIds arrayRemove (Batch) | ja | ja | ja | ok |
| V4-multi | App | Mehrfachverein (SL A, MF B) | verein/mannschaften: nur Kontaktdaten (laufende Saison) | ja | ja | ja | ok |
| V1-admin | App | Admin (admin@, email_verified) | verein/mannschaften: neue Mannschaft + Schütze teamIds arrayUnion in einem Batch | ja | ja | ja | ok |
| V2-admin | App | Admin (admin@, email_verified) | verein/mannschaften: Mannschaft bearbeiten (shooterIds arrayUnion/arrayRemove) + Schützen teamIds | ja | ja | ja | ok |
| V3-admin | App | Admin (admin@, email_verified) | verein/mannschaften: Mannschaft löschen + Schützen teamIds arrayRemove (Batch) | ja | ja | ja | ok |
| V4-admin | App | Admin (admin@, email_verified) | verein/mannschaften: nur Kontaktdaten (laufende Saison) | ja | ja | ja | ok |
| V5 | App | Sportleiter A | verein/mannschaften: Gastschütze (clubId B, kmClubId A) per teamIds zuordnen | ja | ja | ja | ok |
| V6 | App | Sportleiter A | Vereinsdaten (VereinsdatenCard): Sportleiter A ändert clubs/A | ja | ja | ja | ok |
| M1-slA | App | Sportleiter A | mitglieder/import: Schütze aktualisieren (updateDoc, Felder wie Code) | ja | ja | ja | ok |
| M2-slA | App | Sportleiter A | mitglieder/import: Schütze neu anlegen (setDoc, clubId A) | ja | ja | ja | ok |
| M1-vsA | App | Vorstand A | mitglieder/import: Schütze aktualisieren (updateDoc, Felder wie Code) | ja | ja | ja | ok |
| M2-vsA | App | Vorstand A | mitglieder/import: Schütze neu anlegen (setDoc, clubId A) | ja | ja | ja | ok |
| M1-kmOrga | App | KM-Orga (kvRoles) | mitglieder/import: Schütze aktualisieren (updateDoc, Felder wie Code) | ja | ja | ja | ok |
| M2-kmOrga | App | KM-Orga (kvRoles) | mitglieder/import: Schütze neu anlegen (setDoc, clubId A) | ja | ja | ja | ok |
| M1-admin | App | Admin (admin@, email_verified) | mitglieder/import: Schütze aktualisieren (updateDoc, Felder wie Code) | ja | ja | ja | ok |
| M2-admin | App | Admin (admin@, email_verified) | mitglieder/import: Schütze neu anlegen (setDoc, clubId A) | ja | ja | ja | ok |
| M3 | App | Legacy vereinsvertreter clubId A | mitglieder/import (Legacy-Vereinsvertreter A): aktualisieren | ja | ja | ja | ok |
| M4 | App | Legacy vereinsvertreter clubId A | mitglieder/import (Legacy-Vereinsvertreter A): neu anlegen | ja | ja | ja | ok |
| M5 | App | Admin (admin@, email_verified) | admin/mitglieder-import: Batch set(merge) mit fester ID + update, Admin | ja | ja | ja | ok |
| M6 | App | Sportleiter A | mitglieder/import: Sportleiter A importiert Mitglied mit clubId B (Missbrauch) | ja | NEIN | NEIN | ok |
| M7 | App | Sportleiter A | mitglieder/import: Sportleiter A überschreibt Schütze B per updateDoc | ja | NEIN | NEIN | ok |
| AD1 | App | Admin (admin@, email_verified) | admin/shooters: Schütze anlegen (volle Felder inkl. kmStartrechte) | ja | ja | ja | ok |
| AD2 | App | Admin (admin@, email_verified) | admin/shooters: Schütze ändern inkl. clubId | ja | ja | ja | ok |
| AD3 | App | Admin (admin@, email_verified) | SubstitutionDialog (Admin): Batch team_substitutions + rwk_teams + shooters + Übertragungs-Score in Saison-Collection | ja | ja | ja | ok |
| AD4 | App | Sportleiter A | Sportleiter schreibt team_substitutions (Rules: nur Admin, unverändert) | NEIN | NEIN | NEIN | ok |
