# Vorschlag: Firestore-Rules härten

Stand: Analyse von `firestore.rules` (535 Zeilen). **Die Datei wurde nicht geändert.** Dieses Dokument enthält nur Vorschläge.

## Wichtig vorab

- **Regeln werden nicht durch einen Git-Push aktiv.** Sie müssen separat in Firebase veröffentlicht werden (`firebase deploy --only firestore:rules` oder Firebase-Konsole > Firestore > Regeln). Ein Push nach GitHub/Vercel ändert nichts an der Datenbank.
- **Erst im Emulator oder in einem Testprojekt prüfen** (Checkliste am Ende), dann produktiv veröffentlichen. Alte Regeln vorher als Kopie sichern (die Konsole zeigt den Verlauf, ein Rollback ist dort möglich).
- Admin-SDK-Routen (`src/app/api/**`) umgehen die Rules. Nur direkte Client-Zugriffe (`firebase/firestore` im Browser) sind betroffen.
- Reihenfolge der Umsetzung: erst Code anpassen und ausliefern, dann Regel verschärfen. Sonst brechen Seiten.
- Hinweis: Ein Hinweis zu ausgelagerten persönlichen Daten (Schützen) lag mir nicht vor. Punkt B nimmt an, dass persönliche Daten (Geburtsdatum, Adresse, E-Mail usw.) später aus `shooters` in eine nicht öffentliche Collection verschoben werden.

Hilfsfunktionen, die mehrere Vorschläge nutzen (zusätzlich in `firestore.rules` einfügen):

```
// Verein des Nutzers hat eine Vorstands-/Sportleiter-Rolle (nur clubRoles-Map, kein Legacy)
function isClubManager(clubId) {
  return isSportleiter(clubId) || isVorstand(clubId);
}
// Irgendeine Rolle der Map clubRoles für genau diesen Verein
function hasClubRoleFor(clubId) {
  return getUserClubRole(clubId) != null;
}
```

---

## Dringlichkeit 1 (hoch)

### A. Altrolle `mannschaftsfuehrer` gilt für alle Vereine

- **Heute:** `hasLegacyClubAccess`, Zeilen 72-79. Der Teil `(role == 'mannschaftsfuehrer' && clubId != null)` (Zeile 78) gibt jedem Nutzer mit `role=='mannschaftsfuehrer'` Zugriff auf **jeden** Verein. Betroffen sind u. a. `clubs/{id}` update (Z. 124 via `canWriteClub`), `rwk_teams` (Z. 150-162), `km_meldungen` (Z. 202-209), `clubs/{id}/**` (Z. 262-265), `support_sessions` (Z. 307-314).
- **Risiko:** Ein Mannschaftsführer eines Vereins kann Mannschaften, Meldungen und Vereinsdaten aller Vereine ändern. Bei `km_meldungen` zusätzlich: Mannschaftsführer sollen in der KM laut App gar nichts ändern (siehe `requireKMSchreibzugriff`).
- **Vorschlag:**

```
function hasLegacyClubAccess(clubId) {
  return isAuthenticated() &&
         getUserPermissions() != null &&
         clubId != null &&
         (getUserPermissions().role == 'vereinsvertreter' ||
          getUserPermissions().role == 'mannschaftsfuehrer') &&
         (getUserPermissions().clubId == clubId ||
          getUserPermissions().assignedClubId == clubId);
}
```

  Für `km_meldungen` (Z. 204-208) zusätzlich Legacy entfernen, weil dort nur Sportleiter/Vorstand/Orga schreiben dürfen:

```
allow write: if isSuperAdmin() || isKmOrgaGlobal() ||
             isSportleiter(resource.data.clubId) || isVorstand(resource.data.clubId);
```

  (Beim Anlegen ist `resource` leer; die App legt Meldungen über API-Routen an. Falls der Client direkt anlegt, `request.resource.data.clubId` für `create` verwenden.)
- **Betroffen / vorher prüfen:** Nutzer, die nur `role: 'mannschaftsfuehrer'` mit `clubId`/`assignedClubId` haben. Wenn dort weder `clubId` noch `assignedClubId` gesetzt ist (nur `clubIds`, `representedClubs` oder `clubRoles`), verlieren sie den Zugriff. Vorher per Admin-Skript/Export prüfen, welche `user_permissions` nur `role` ohne `clubRoles` haben, und ihnen `clubRoles: {<clubId>: 'MANNSCHAFTSFUEHRER'}` setzen. Betrifft `/verein/**` (Mannschaften, Ergebnisse) und `shared-results-complete.tsx`.

### B. `shooters`: Schreiben nur für den eigenen Verein, Feld-Allowlist

- **Heute:** Z. 132-136. `read: if true` (öffentlich, inklusive persönlicher Daten), `create, update: if isSuperAdmin() || hasAnyClubOrKvRole()`. `hasAnyClubOrKvRole()` (Z. 104-110) ist wahr, sobald irgendein Rollenfeld existiert.
- **Risiko:** Jeder angemeldete Nutzer mit irgendeiner Rolle kann jeden Schützen aller Vereine ändern (Verein, Name, Mannschaftszuordnung, Startrechte). Jeder Anonyme kann alle Schützendaten lesen.
- **Vorschlag Schreiben (Stufe 1):**

```
function shooterFieldsOk() {
  // nur diese Felder dürfen Vereinsnutzer verändern; Rest nur Admin/KM-Orga
  return request.resource.data.diff(resource.data).affectedKeys()
         .hasOnly(['teamIds', 'name', 'firstName', 'lastName', 'gender',
                   'birthYear', 'updatedAt', 'isActive', 'mitgliedsnummer']);
}

match /shooters/{shooter} {
  allow read: if true;   // Stufe 2: einschränken, siehe unten
  allow create: if isSuperAdmin() || isKmOrgaGlobal() ||
                (request.resource.data.clubId is string &&
                 (isClubManager(request.resource.data.clubId) ||
                  isMannschaftsfuehrer(request.resource.data.clubId) ||
                  hasLegacyClubAccess(request.resource.data.clubId)));
  allow update: if isSuperAdmin() || isKmOrgaGlobal() ||
                (request.resource.data.clubId == resource.data.clubId &&   // Verein nicht änderbar
                 (isClubManager(resource.data.clubId) ||
                  isMannschaftsfuehrer(resource.data.clubId) ||
                  hasLegacyClubAccess(resource.data.clubId)) &&
                 shooterFieldsOk());
  allow delete: if false;
}
```

  Die Feldliste muss an die tatsächlichen Felder angepasst werden (im Code prüfen: `src/app/verein/**`, `shared-results-complete.tsx`, `TeamRestructureDialog.tsx`, `SubstitutionDialog.tsx`).
- **Lesen (Stufe 2):** Wenn persönliche Daten in eine eigene Collection ausgelagert sind (z. B. `shooters_private/{id}` oder `clubs/{clubId}/mitglieder`), kann `shooters` öffentlich bleiben (nur Name, Verein, Team) und die Privat-Collection `read: if hasClubRoleFor(resource.data.clubId) || isSuperAdmin() || isKmOrgaGlobal()` bekommen. Vorher alle öffentlichen Seiten prüfen (`rwk-tabellen`, `src/app/page.tsx`), welche Felder sie lesen.
- **Betroffen / vorher anpassen:**
  - `src/app/admin/shooters/page.tsx` (Admin: bleibt erlaubt),
  - `src/app/admin/mitglieder-import/page.tsx` und `src/app/mitglieder/import/page.tsx` (Import legt Schützen an; `clubId` muss gesetzt sein),
  - `src/app/admin/teams/page.tsx` (Admin) und `src/app/verein/mannschaften/page.tsx` (Z. 586, 818: schreibt `teamIds` an Schützen; bei Schützen **anderer** Vereine, z. B. Gastschützen, wird es abgelehnt),
  - `src/components/admin/SubstitutionDialog.tsx` (Z. 221), `TeamRestructureDialog.tsx`,
  - `src/components/results/shared-results-complete.tsx` (Z. 885, legt Schützen an) und `src/app/rwk-tabellen/_hooks/useRwkTabellenData.ts` (Z. 1209, `setDoc`),
  - `src/lib/services/excel-import-service.ts` (Z. 95, `addDoc`).
  - Schreibzugriffe auf Schützen anderer Vereine müssen über eine API-Route (Admin SDK, mit Rollenprüfung) laufen.
  - Die Schützen haben mehrere Vereinsfelder (`clubId`, `rwkClubId`, `kmClubId`, `kmStartrechte`). Die Regel nutzt nur `clubId`; vorher klären, welches Feld maßgeblich ist.

### C. `user_permissions` öffentlich lesbar

- **Heute:** Z. 329-330 `allow read: if true; // für Namen-Anzeige`.
- **Risiko:** Das Dokument enthält E-Mail, Rollen (`clubRoles`, `kvRoles`, `platformRole`), `clubIds`, ggf. Adresse (`strasse`, `plz`, `wohnort`), Benachrichtigungs- und Social-Einstellungen. Jeder Anonyme kann per UID oder per Collection-Abfrage alle Nutzer samt Rollen auslesen (Angriffsliste für Phishing und Rechte-Analyse).
- **Wo der Client fremde Dokumente liest (git grep):**
  - `src/app/admin/email-system/page.tsx:91` (Collection komplett; nur Admin-Seite),
  - `src/app/admin/user-management/user-list.tsx:51` (Collection komplett; Admin-Seite),
  - `src/app/admin/user-management/page.tsx` (Admin),
  - `src/app/admin/support-access/page.tsx:96,156,205` (Admin; schreibt),
  - `src/lib/services/user-service.ts:14,42` (liest beliebige UIDs). Wird im Code von **keiner** Datei importiert (git grep nach `UserService` und `user-service`); kann gelöscht werden.
  - Alle anderen Fundstellen lesen nur das **eigene** Dokument (`AuthProvider.tsx:155`, `login/page.tsx:99,201`, `ClubContext.tsx:94`, `useClubId.ts:32`, `club-utils.ts:12`, `schiessnachweis/profil/page.tsx:43`, `notification-service.ts`, `km-auth-service.ts:28`).
- **Vorschlag:**

```
match /user_permissions/{userId} {
  allow read: if isSuperAdmin() || isKmOrgaGlobal() ||
              (isAuthenticated() && request.auth.uid == userId);
  // write/update/create wie bisher
}
```

  `isKmOrgaGlobal()` ist optional; nur nötig, wenn KM-Orga-Seiten Nutzerlisten laden (bisher nicht gefunden). Wenn die Admin-Seiten nur als admin@ laufen, reicht `isSuperAdmin()`.
- **Ersatz für Namen-Anzeige:** Falls irgendwo ein Anzeigename fremder Nutzer gebraucht wird (heute nicht gefunden), ein separates Dokument `public_profiles/{uid}` (Collection existiert schon, Z. 430-433) mit nur `displayName` verwenden, beim Anlegen/Ändern des Namens mitschreiben (serverseitig oder in `profil/page.tsx`). Die bestehende Regel für `public_profiles` erlaubt dem Nutzer das Schreiben seines eigenen Dokuments.
- **Vorher prüfen:** Der Admin-Zugriff läuft über `isSuperAdmin()`. Der Login `admin@rwk-einbeck.de` hat Zugriff über die E-Mail. Andere Admins (z. B. `stephanie.buenger@gmx.de`) hätten in der Admin-Oberfläche ohne `platformRole: 'SUPER_ADMIN'` dann keine Nutzerliste mehr (siehe `ROLLEN-UND-RECHTE.md`).

### D. `audit_logs` und `login_events`: `create: if true`

- **Heute:** Z. 361-371. Kommentar "AdminSDK erstellt Logs", aber der Client schreibt direkt: `audit-service.ts:63` (`addDoc`) und `login-monitor-service.ts:17`.
- **Risiko:** Jeder (auch ohne Login) kann beliebig viele und beliebig gefälschte Protokolleinträge anlegen (Spam, Kostenanstieg, gefälschte Spuren, Verdrängung echter Einträge).
- **Vorschlag `audit_logs`:**

```
match /audit_logs/{log} {
  allow read: if isSuperAdmin();
  allow create: if isAuthenticated() &&
                request.resource.data.keys().hasOnly(['userId','userEmail','userName','action','collectionName','documentId','details','oldData','newData','timestamp','metadata','ipAddress','userAgent']) &&
                request.resource.data.action in ['create','update','delete'] &&
                request.resource.data.userId == request.auth.uid;
  allow update, delete: if false;
}
```

  Die Feldliste mit dem Objekt `auditEntry` in `src/lib/services/audit-service.ts` (Z. 41-60) abgleichen. Standardwert dort ist `userId = 'system'` (Z. 37); die Regel `userId == request.auth.uid` verlangt, dass der Aufrufer immer `metadata.userId` setzt. Alternativ die Bedingung `userId == request.auth.uid` weglassen und nur Feldprüfung nutzen.
- **Vorschlag `login_events`:** Fehlgeschlagene Logins sind per Definition nicht angemeldet. Besser: Schreiben über eine API-Route (Admin SDK, mit Rate-Limit) und die Regel auf `create: if false` setzen. Kurzfristig:

```
match /login_events/{event} {
  allow create: if request.resource.data.keys().hasOnly(['type','email','timestamp','errorCode','userAgent']) &&
                request.resource.data.type in ['success','failed','blocked'] &&
                request.resource.data.email is string && request.resource.data.email.size() < 200 &&
                (request.resource.data.userAgent == null || request.resource.data.userAgent.size() <= 100);
  allow read: if isSuperAdmin();
  allow update, delete: if false;
}
```
- **Betroffen:** `audit-service.ts` (alle Aufrufer, die ohne Login auditieren würden, schlagen still fehl), `login-monitor-service.ts` (Aufruf in `login/page.tsx`; Fehler werden dort bereits verschluckt).

---

## Dringlichkeit 2 (mittel)

### E. Schreibrechte für `support_tickets`, `feedback`, `ausbildung_anmeldungen`, `events`, `league_updates`

| Collection | Heute (Zeile) | Risiko | Vorschlag |
|---|---|---|---|
| `support_tickets` | `create: if true` (382) | Spam, beliebige Felder/Größe | Feldliste + Längenprüfung, optional nur angemeldet |
| `feedback` | `create: if true`, `read: if true` (396-397) | Spam; öffentliches Lesen zeigt Texte und evtl. E-Mails aller | Lesen nur Admin; Durchschnitt per API/Aggregat-Dokument |
| `ausbildung_anmeldungen` | `create: if true` (527) | Spam, Fremddaten | `create: if false`, nur über `/api/ausbildung/anmelden` (existiert, Admin SDK) |
| `events` | `create, update: if isAuthenticated()` (377) | Jeder Angemeldete kann alle Termine überschreiben | nur Admin/KM-Orga/Club-Manager |
| `league_updates` | `create, update: if isAuthenticated()` (416) | Jeder Angemeldete kann Liga-Meldungen fälschen/überschreiben | `create` mit Rollenprüfung, `update: if isSuperAdmin()` |

Konkrete Regeln:

```
match /support_tickets/{ticket} {
  allow create: if request.resource.data.keys().hasOnly(['subject','message','email','name','category','priority','status','createdAt','userId','userAgent','clubId','url']) &&
                request.resource.data.message is string && request.resource.data.message.size() <= 5000 &&
                request.resource.data.status == 'open';
  allow read, update, delete: if isSuperAdmin();
}

match /feedback/{feedbackId} {
  allow create: if request.resource.data.keys().hasOnly(['rating','comment','timestamp','page','email','name','userId']) &&
                request.resource.data.rating is number &&
                request.resource.data.rating >= 1 && request.resource.data.rating <= 5 &&
                (!('comment' in request.resource.data) || request.resource.data.comment.size() <= 2000);
  allow read, update, delete: if isSuperAdmin();   // Durchschnitt: siehe Betroffen
}

match /ausbildung_anmeldungen/{anmeldungId} {
  allow create: if false;     // nur API-Route (Admin SDK)
  allow read, update, delete: if isSuperAdmin();
}

match /events/{event} {
  allow read: if true;
  allow create, update: if isSuperAdmin() || isKmOrgaGlobal() ||
       (isAuthenticated() && getUserPermissions() != null &&
        getUserPermissions().clubRoles != null &&
        getUserPermissions().clubRoles.values().hasAny(['SPORTLEITER','VORSTAND']));
  allow delete: if isSuperAdmin();
}

match /league_updates/{update} {
  allow read: if true;
  allow create: if isSuperAdmin() || hasAnyClubOrKvRole();   // Ergebnismeldung durch Vereine
  allow update, delete: if isSuperAdmin();
}
```

- **Feldlisten** vor Aktivierung gegen die echten Dokumente abgleichen (`src/app/support/page.tsx` Z. ~51-60 `ticketData`; `src/components/feedback/FeedbackWidget.tsx:51`; Ausbildung: `src/lib/services/ausbildung-service.ts:141`).
- **Betroffen / vorher anpassen:**
  - `feedback`: `src/app/support/page.tsx:51,60` liest alle Feedbacks (Durchschnittsbewertung) ohne Login. Vorher durch eine API-Route oder ein Aggregat-Dokument (`app_stats` ist Admin-only, also z. B. neues `public_stats/feedback`) ersetzen. Bis dahin `read: if true` lassen oder nur `rating` freigeben (Rules können keine Felder filtern).
  - `ausbildung_anmeldungen`: `ausbildung-service.ts:141` (`addDoc` im Client) auf `fetch('/api/ausbildung/anmelden')` umstellen.
  - `events`: `src/app/termine/edit/[id]/page.tsx:111` und `termine/verwaltung/page.tsx`. Wer darf Termine pflegen? Klären, bevor die Rolle in die Regel kommt.
  - `league_updates`: `src/components/results/shared-results-complete.tsx:940` (`addDoc`). `update` wird dort nicht benutzt (nur `addDoc`); prüfen.

### F. `rwk_scores_*` mit beliebigen Collection-Namen

- **Heute:** Z. 174-182 und 211-214. Die Wildcard `match /{collection}/{score}` gilt für jede Collection; die Bedingung `collection.matches('rwk_scores_.*')` lässt jeden Namen mit diesem Präfix zu (`rwk_scores_irgendwas`). Gleiches gilt für `km_meldungen_.*` (`{document=**}`, Schreiben nur Admin/KM-Orga).
- **Risiko:** Jeder angemeldete Rollenträger kann beliebige neue `rwk_scores_*`-Collections anlegen und mit Ergebnissen füllen (Datenmüll, Kosten). Anlegen ist nicht auf den eigenen Verein beschränkt: Es gibt keine Prüfung, ob `clubId`/`shooterId` zum Nutzer gehört.
- **Vorschlag:** Nur Saison-IDs im erwarteten Format zulassen (Format an echte Namen anpassen, z. B. `rwk_scores_2025_26` oder `rwk_scores_<seasonId>`; per Export der Collection-Namen prüfen):

```
function isScoresCollection(c) {
  return c.matches('rwk_scores_[0-9]{4}(_[0-9]{2,4})?');
}
match /{collection}/{score} {
  allow read: if isScoresCollection(collection);
  allow create: if isScoresCollection(collection) && isAuthenticated() &&
                isValidRingCount(request.resource.data.totalRinge) &&
                (isSuperAdmin() ||
                 isClubManager(request.resource.data.clubId) ||
                 isMannschaftsfuehrer(request.resource.data.clubId) ||
                 hasLegacyClubAccess(request.resource.data.clubId));
  allow update, delete: if isScoresCollection(collection) && isSuperAdmin();
}
```

  Vorher in der App prüfen, wie die Dokumente aufgebaut sind (`clubId` im Score vorhanden? sonst `get()` auf `rwk_teams`). `src/lib/services/rwk-score-service.ts`, `shared-results-complete.tsx`. `rwk_scores` (Z. 164-171) gilt entsprechend.
- **Betroffen:** Ergebniserfassung in `/verein/**` und `shared-results-complete.tsx`. Format der Saison-ID in der Datenbank zuerst prüfen, sonst werden Ergebnisse abgelehnt.

### G. `support_sessions`

- **Heute:** Z. 307-314. `create` für jeden mit `hasClubAccess(clubId)`, `update` für jeden mit Zugriff auf den Verein (auch Mannschaftsführer, auch Legacy-Mannschaftsführer aller Vereine, siehe A).
- **Risiko:** Ein Vereinsnutzer kann in seiner Session `adminUid`, `isActive`, `expiresAt` oder `accessLog` verändern. Die Admin-Seite aktiviert Sessions über das Feld `adminUid` und `isActive`. Wer dort selbst `isActive` und `expiresAt` setzt, schaltet seinen eigenen "Supportzugang" frei.
- **Vorschlag:**

```
match /support_sessions/{document} {
  allow read: if isSuperAdmin() ||
              (resource.data.clubId != null && (isClubManager(resource.data.clubId)));
  allow create: if isAuthenticated() &&
                isClubManager(request.resource.data.clubId) &&
                request.resource.data.createdBy == request.auth.uid &&
                request.resource.data.isActive == true &&
                request.resource.data.adminUid == '' &&
                request.resource.data.expiresAt is timestamp &&
                request.resource.data.expiresAt <= request.time + duration.value(1, 'd');
  allow update: if isSuperAdmin();      // Admin aktiviert/beendet; Verein beendet per Button -> siehe Betroffen
  allow delete: if isSuperAdmin();
}
```
- **Betroffen:** `src/app/support-zugang/page.tsx:98` (erzeugt die Session mit `addDoc`; Feldwerte `adminUid: ''`, `isActive: true`, `createdBy` stimmen mit der Regel überein, `createdAt/expiresAt` sind `Timestamp`). Wenn der Verein selbst seine Session beenden können soll, `update` für den Verein auf `affectedKeys().hasOnly(['isActive','endedAt'])` und `isActive == false` erlauben. `src/app/admin/support-access/page.tsx` (nur Admin).

### H. `email_contacts`, `email_history`, `email_templates`

- **Heute:** Z. 269-291. Jeder mit einer SPORTLEITER- oder VORSTAND-Rolle in **irgendeinem** Verein darf **alle** Kontakte und den gesamten Verlauf lesen und schreiben (`clubRoles.values().hasAny(...)`).
- **Risiko:** Ein Sportleiter eines Vereins sieht und ändert Kontakte aller anderen Vereine. Der Verlauf enthält Empfänger und Inhalte.
- **Vorschlag** (setzt voraus, dass die Dokumente ein Feld `clubId` haben; falls nicht, nur Admin/KM-Orga zulassen):

```
match /email_contacts/{document} {
  allow read, delete: if isSuperAdmin() || isKmOrgaGlobal() ||
                      (resource.data.clubId != null && isClubManager(resource.data.clubId));
  allow create: if isSuperAdmin() || isKmOrgaGlobal() ||
                (request.resource.data.clubId != null && isClubManager(request.resource.data.clubId));
  allow update: if isSuperAdmin() || isKmOrgaGlobal() ||
                (isClubManager(resource.data.clubId) &&
                 request.resource.data.clubId == resource.data.clubId);
}
match /email_history/{document} { /* gleiches Muster */ }
match /email_templates/{document} {
  allow read: if isAuthenticated();
  allow write: if isSuperAdmin() || isKmOrgaGlobal();
}
```
- **Betroffen:** Einzige gefundene Client-Nutzung ist `src/app/admin/email-system/page.tsx` (Admin-Seite; Kontakte Z. 137, 404, 446, 482) und das Import-Skript `src/scripts/import-contacts.ts`. `email_history` wird im Client nicht gelesen (git grep ohne Treffer, vermutlich nur über API-Routen). Wenn Kontakte kein `clubId` haben, bleibt es bei Admin/KM-Orga; Sportleiter verlieren dann den Zugriff. Prüfen, ob Sportleiter die Seite überhaupt aufrufen (das Layout `admin/layout.tsx` lässt nur `admin@rwk-einbeck.de` zu, siehe Rollen-Dokument).

### I. `clubs/{id}/**` (IBAN/BIC)

- **Heute:** Z. 261-265: `read: if hasClubAccess(clubId)`, `write: if canWriteClub(clubId)`. `hasClubAccess` (Z. 82-86) genügt irgendeine Rolle des Vereins, auch Mannschaftsführer; wegen A gilt es für Legacy-Mannschaftsführer für **alle** Vereine.
- **Risiko:** Mannschaftsführer sehen Vereinsfinanzdaten (IBAN, BIC, Kontoinhaber, siehe `club-migration-service.ts` Z. 96-98), Protokolle, Wahlen, Mitglieder.
- **Hinweis:** Das Hauptdokument `clubs/{id}` ist **öffentlich lesbar** (Z. 120). Wenn dort IBAN/BIC stehen, sind sie öffentlich. Im Code lege ich nur im Migrationsservice IBAN-Felder an (in einer Mitglieder-/Vereinsstruktur unter `clubs/{id}/...`); die tatsächliche Datenlage in Firestore prüfen und IBAN/BIC nicht im Hauptdokument speichern.
- **Vorschlag:**

```
match /clubs/{clubId}/{document=**} {
  allow read, write: if isSuperAdmin() || isClubManager(clubId);
}
```

  Für Unterdokumente mit Daten für alle Vereinsrollen (z. B. Mannschaftsführer sehen ihre Mannschaften) eigene `match`-Blöcke vor diesen setzen.
- **Betroffen:** Welche Seiten Unterdokumente von `clubs` lesen, ist per Pfad nicht eindeutig zu finden (`getClubCollection` in `club-utils.ts` baut Pfade dynamisch). Vor der Umstellung im Emulator alle Seiten der Vereinsverwaltung (Mitglieder, Protokolle, Wahlen unter `/verein/**`) durchklicken. Der Mannschaftsführer-Zugang zu diesen Daten ist nach der Änderung weg, das ist gewollt.

---

## Dringlichkeit 3 (niedrig, Hinweise)

- `isSuperAdmin()` (Z. 30-34) prüft `request.auth.token.email == 'admin@rwk-einbeck.de'` ohne `email_verified == true`. Ergänzen: `request.auth.token.email_verified == true`, sonst reicht eine Registrierung mit dieser Adresse bei einer Konfiguration, die unbestätigte Adressen zulässt. Vor dem Aktivieren prüfen, dass das Admin-Konto eine bestätigte E-Mail hat.
- `users/{userId}` (Z. 355-359): Jeder Nutzer darf sein eigenes Dokument komplett schreiben. `requireRole()` in `api-auth.ts` liest `users/{uid}.role`; wird aktuell nirgends aufgerufen. Solange das so bleibt, ungefährlich. Besser: `users` auf Felder ohne `role` beschränken oder `requireRole` entfernen.
- `training_groups` `create` und `members` `create: if isSuperAdmin() || isAuthenticated()` (Z. 455): jeder Angemeldete kann sich in fremde Gruppen eintragen. Nur relevant, wenn Social Training genutzt wird.
- `social_training_results` `read: if true` und `social_profiles` `read: if true` (Z. 424, 484): öffentlich, bewusst für Community; prüfen, ob das gewollt ist.
- `team_substitutions` `write: if isSuperAdmin()` (Z. 186): Auswechslungen durch Vereine laufen also über Admin-SDK-Routen; passt.

---

## Test-Checkliste (Firebase-Emulator / Testprojekt)

Vorbereitung: `firebase emulators:start --only firestore` (oder separates Testprojekt), Regeln aus der geänderten Datei laden, Testdaten ohne echte Personendaten anlegen. Rules-Unit-Tests mit `@firebase/rules-unit-testing` oder manuell in der Konsole (Regel-Playground).

Testnutzer (jeweils `user_permissions`-Dokument):

1. Admin (`admin@rwk-einbeck.de`, E-Mail bestätigt)
2. KM-Orga (`kvRoles: {…: 'KV_KM_ORGA'}`) und Altform (`kvRole: 'KV_KM_ORGA'`)
3. Sportleiter Verein A (`clubRoles: {A: 'SPORTLEITER'}`)
4. Vorstand Verein A
5. Mannschaftsführer Verein A (`clubRoles`)
6. Legacy `role: 'mannschaftsfuehrer'`, `clubId: A`
7. Legacy `role: 'vereinsvertreter'`, `clubId: A`
8. Mehrfachverein (Sportleiter A, Mannschaftsführer B)
9. Nutzer mit Rolle nur in Verein B
10. Angemeldet ohne Rollen (Social-Training-Nutzer)
11. Nicht angemeldet

Pro Änderung prüfen (Soll = erlaubt, Nein = abgelehnt):

| Test | Soll |
|---|---|
| A: Legacy-Mannschaftsführer A ändert `rwk_teams` von Verein B | Nein |
| A: Legacy-Mannschaftsführer A ändert `rwk_teams` von Verein A | ja |
| A: Mannschaftsführer ändert `km_meldungen` Verein A | Nein |
| B: Sportleiter A ändert Schützen Verein A (erlaubte Felder) | ja |
| B: Sportleiter A ändert Schützen Verein B | Nein |
| B: Sportleiter A ändert `clubId` eines Schützen | Nein |
| B: Admin / KM-Orga ändert beliebigen Schützen | ja |
| C: Nicht angemeldet liest `user_permissions/{uid}` | Nein |
| C: Nutzer liest eigenes Dokument; fremdes Dokument | ja / Nein |
| C: Admin liest Collection `user_permissions` (Benutzerverwaltung, E-Mail-System) | ja |
| C: Nutzer ändert eigene Rollenfelder | Nein |
| D: Nicht angemeldet schreibt `audit_logs` | Nein |
| D: Angemeldeter Audit-Eintrag mit eigenem `userId` | ja |
| D: `login_events` mit Fremdfeld oder zu langem Text | Nein |
| E: Ticket mit 10 000 Zeichen oder unbekanntem Feld | Nein |
| E: Normales Ticket anonym | ja |
| E: Client-`addDoc` in `ausbildung_anmeldungen` | Nein (API-Route funktioniert) |
| E: Nutzer ohne Rolle ändert `events` | Nein |
| E: `update` auf `league_updates` durch Sportleiter | Nein |
| F: Anlegen in `rwk_scores_test123` | Nein |
| F: Ergebnis in `rwk_scores_<echte Saison>` für eigenen / fremden Verein | ja / Nein |
| G: Verein setzt in `support_sessions` `adminUid` oder verlängert `expiresAt` | Nein |
| H: Sportleiter A liest `email_contacts` von Verein B | Nein |
| I: Mannschaftsführer A liest `clubs/A/…`; Sportleiter A liest | Nein / ja |

App-Smoke-Test gegen den Emulator (`NEXT_PUBLIC_*`-Emulator-Konfiguration lokal, keine `.env`-Änderung im Repository): Login, Dashboard-Auswahl, `/verein/**` (Mannschaften, Ergebnisse erfassen), `/rwk-tabellen` (anonym), `/km/**` und `/km-orga/**`, `/admin/**` (Nutzerverwaltung, E-Mail-System, Support-Zugang), `/support`, `/termine`, Ausbildung-Anmeldung, Login-Fehlversuch.

Veröffentlichen: erst nach bestandenen Tests `firebase deploy --only firestore:rules` mit dem Zielprojekt (`.firebaserc` prüfen). Direkt danach produktiv testen (Login, Ergebnis erfassen, Tabellen). Bei Problemen in der Konsole auf die vorherige Regelversion zurückgehen.
