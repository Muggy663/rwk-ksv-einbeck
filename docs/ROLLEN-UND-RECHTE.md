# Rollen und Rechte: Ist-Zustand und Vorschlag

Stand: Lesende Analyse, kein Code geändert. Quellen: `firestore.rules`, `src/lib/auth/api-auth.ts`, `src/components/auth/AuthProvider.tsx`, `src/hooks/useKMAuth.ts`, `src/lib/km/meldung-rechte.ts`, `src/lib/permissions/memberPermissions.ts` (liegt unter `lib/permissions/`, nicht `lib/auth/`), `src/lib/clubs/userClubs.ts`, `src/app/verein/layout.tsx`, `src/app/admin/layout.tsx`, `src/app/km-orga/layout.tsx`.

## 1. Datenmodell (`user_permissions/{uid}`)

| Feld | Bedeutung |
|---|---|
| `platformRole` | `'SUPER_ADMIN'` (neu) |
| `role` | Legacy-String: `superadmin`, `admin`, `km_organisator`, `vereinsvertreter`, `mannschaftsfuehrer`, `vereinsvorstand` |
| `kvRoles` (Map) und `kvRole` (String) | Kreisverbandsrollen: `KV_WETTKAMPFLEITER`, `KV_KM_ORGA`, `KM_ORGANISATOR` |
| `clubRoles` (Map `clubId -> Rolle`) | `SPORTLEITER`, `VORSTAND`, `MANNSCHAFTSFUEHRER`, `KASSENWART`, `SCHRIFTFUEHRER` |
| `clubId`, `assignedClubId`, `clubIds`, `representedClubs` | Vereinszuordnung (vier Felder, historisch gewachsen) |

Vereine eines Nutzers werden zentral in `deriveUserClubIds` (`userClubs.ts`) abgeleitet: `representedClubs`, sonst Schlüssel von `clubRoles`, sonst `clubIds`, sonst `clubId`. Die Rules nutzen diese Ableitung nicht; sie prüfen `clubRoles[clubId]`, `clubId` und `assignedClubId`.

## 2. Wie "Admin" heute geprüft wird

| Ort | Prüfung |
|---|---|
| `firestore.rules` `isSuperAdmin()` (Z. 30-34) | E-Mail `admin@rwk-einbeck.de` **oder** `platformRole == 'SUPER_ADMIN'` |
| `api-auth.ts` `requireAdmin` (Z. 141-163) | nur E-Mail-Liste `admin@rwk-einbeck.de`, `stephanie.buenger@gmx.de`; **kein** `platformRole` |
| `api-auth.ts` `requireKMAuth` (Z. 77) | beide E-Mails gelten als Orga; sonst `istKMOrga(data)` |
| `api-auth.ts` `requireRole` | liest `users/{uid}.role` (andere Collection); nirgends aufgerufen |
| `AuthProvider.tsx` (Z. 134) | nur E-Mail `admin@rwk-einbeck.de` erhält virtuelle Rechte `role: 'superadmin'`; kein Lesen von `user_permissions` für diesen Nutzer |
| `memberPermissions.ts` (Z. 31-60) | Admin: E-Mail `admin@` oder `platformRole` oder `role=='superadmin'`; KM-Orga zusätzlich per E-Mail `stephanie.buenger@gmx.de` |
| `meldung-rechte.ts` `istKMOrga` | `platformRole`, `role` in (`superadmin`, `admin`, `km_organisator`) oder KV-Rolle; **ohne** E-Mail-Prüfung |
| `useKMAuth.ts` | `platformRole`, `role` in (`superadmin`, `admin`, `km_organisator`) oder KV-Rolle |
| `admin/layout.tsx` (Z. 39) | nur E-Mail `admin@rwk-einbeck.de` |
| `km-orga/layout.tsx` (Z. 27-28) | E-Mail `admin@` oder (`useKMAuth.userRole == 'km_organisator'` und KM-Zugang) |
| `verein/layout.tsx` (Z. 161) | E-Mail `admin@` ohne `clubRoles` wird nach `/admin` umgeleitet |

## 3. Tabelle: Rolle x Funktion x wo geprüft

Legende: ja = erlaubt, nein = nicht erlaubt, (R) = Rules, (A) = API-Routen, (UI) = Layout/Hook. "-" = keine eigene Prüfung gefunden.

| Rolle | Admin-Bereich `/admin` | KM-Orga `/km-orga` | KM melden/ändern | Vereinsbereich `/verein` | RWK-Ergebnisse erfassen | Mitglieder bearbeiten |
|---|---|---|---|---|---|---|
| `admin@rwk-einbeck.de` | ja (UI E-Mail; R E-Mail) | ja (UI) | ja (A, R) | Umleitung nach `/admin`, ohne `clubRoles` (UI) | ja (R) | ja (`memberPermissions`) |
| `platformRole: SUPER_ADMIN` (andere E-Mail) | **nein** (UI nur E-Mail) | über `userRole 'admin'` nein, siehe unten | ja (A `istKMOrga`, R) | über Rollen | ja (R) | ja |
| `stephanie.buenger@gmx.de` | nein (UI), aber Admin-API ja (`requireAdmin`) | je nach `kvRoles` (UI); in A immer Orga | ja (A) | je nach Rolle | je nach Rolle (R: keine E-Mail-Regel) | ja (`memberPermissions`) |
| `KV_WETTKAMPFLEITER` | nein | ja | ja (A, R `isKmOrgaGlobal`) | je nach Rolle | ja, wenn Rolle vorhanden (R `hasAnyClubOrKvRole`) | ja |
| `KV_KM_ORGA` / `KM_ORGANISATOR` | nein | ja | ja (A, R) | je nach Rolle | wie oben | ja |
| `SPORTLEITER` (Verein X) | nein | nein (nur wenn zusätzlich KV-Rolle) | ja für Vereine mit Rolle SPORTLEITER (A `istKMSportleiter` + `kmVereineFuerNutzer`; R `isSportleiter`) | ja | ja (R) | ja, für erlaubte Vereine |
| `VORSTAND` | nein | nein | R ja (`km_meldungen`), A nein (`requireKMSchreibzugriff` verlangt Sportleiter); **uneinheitlich** | ja | ja (R) | nein (`memberPermissions` kennt Vorstand nicht) |
| `MANNSCHAFTSFUEHRER` | nein | nein | nein (A, UI); R: Legacy-Variante ja (siehe Z. 78) | ja | ja (R `rwk_teams`, `rwk_scores`) | nein |
| `KASSENWART`, `SCHRIFTFUEHRER` | nein | nein | nein | UI `verein/layout.tsx` lehnt ab (nur SPORTLEITER, VORSTAND, MANNSCHAFTSFUEHRER, Legacy); `AuthProvider` akzeptiert sie als gültige Rolle | R: `hasClubAccess` ja (lesen), `canWriteClub` nein | nein |
| Legacy `role: vereinsvertreter` | nein | nein | R ja (`hasLegacyClubAccess`), A ja (`requireKMAuth` lässt zu, `requireKMSchreibzugriff` nein) | ja | ja | nein |
| Legacy `role: mannschaftsfuehrer` | nein | nein | R ja für **alle** Vereine (Z. 78) | ja | ja | `memberPermissions`: Rolle `mannschaftsfuehrer`, nur lesen, falls implementiert |
| Legacy `role: km_organisator` | nein | ja | ja | nein | je nach `hasAnyClubOrKvRole` | ja |
| angemeldet ohne Rollen | nein | nein | nein | nein | nein | nein |

## 4. Inkonsistenzen

1. **Admin-Definition.**
   - Rules: `admin@` **oder** `platformRole == 'SUPER_ADMIN'`.
   - `admin/layout.tsx`: nur `admin@`. Ein Nutzer mit `platformRole: 'SUPER_ADMIN'` und anderer E-Mail darf in der Datenbank alles, kommt aber nicht in `/admin`.
   - `requireAdmin` (API): Liste aus zwei E-Mails, **ignoriert** `platformRole`. Ein SUPER_ADMIN ohne diese E-Mails wird von allen Admin-API-Routen mit 403 abgewiesen.
   - `AuthProvider`: nur `admin@` bekommt `role: 'superadmin'`; der Rest läuft über das `user_permissions`-Dokument.
2. **`stephanie.buenger@gmx.de`** gilt in `requireAdmin`, `requireKMAuth` (isOrga), `memberPermissions` (KM-Orga) als Admin/Orga. In den Rules, im `admin/layout.tsx` und in `AuthProvider` gilt sie nicht. Wirkung: Die API erlaubt Dinge, die dieselbe Person direkt in Firestore nicht darf, und die Oberfläche zeigt den Admin-Bereich nicht an. Außerdem ist die E-Mail im Code fest eingetragen (vier Stellen: `api-auth.ts` zweimal, `memberPermissions.ts`; zusätzlich `ADMIN_EMAIL` in `AuthProvider.tsx`, `verein/layout.tsx`, `memberPermissions.ts`, Rules).
3. **Legacy-Felder vs. neue Felder.** `role`/`kvRole` (String) und `clubRoles`/`kvRoles` (Map) laufen parallel. Alle Prüfstellen akzeptieren beide Varianten, aber jede mit leicht anderer Liste:
   - `role: 'admin'` zählt in `istKMOrga` und `useKMAuth` als Admin, in `memberPermissions.derivePermissions` und in den Rules **nicht**.
   - `KM_ORGANISATOR` gilt in Rules, `useKMAuth`, `istKMOrga`, aber nicht in `memberPermissions` (dort nur `KV_KM_ORGA`, `KV_WETTKAMPFLEITER`).
   - `role: 'vereinsvorstand'` wird nur in `requireKMAuth` erwähnt, sonst nirgends.
4. **KASSENWART / SCHRIFTFUEHRER.** `AuthProvider` zählt sie als gültige Vereinsrolle. `verein/layout.tsx` nennt sie nicht und zeigt den Fehler "Benutzer hat keine gültige Rolle für den Vereinsbereich". Die Rules kennen sie nicht als Funktion (`getUserClubRole != null` reicht aber für `hasClubAccess`, also Lesen von `clubs/{id}/**`). Ergebnis: Nutzer mit diesen Rollen sind nach dem Login im Vereinsbereich blockiert, aber in der Datenbank lesend berechtigt.
5. **Vorstand in der KM.** Rules erlauben `VORSTAND` Schreiben in `km_meldungen`; `requireKMSchreibzugriff` und `useKMAuth` lassen nur `SPORTLEITER` zu. Die API ist strenger, die Rules sind es nicht (Direktzugriff mit Client-SDK umgeht die API).
6. **Mannschaftsführer in den Rules.** `role == 'mannschaftsfuehrer'` gilt für alle Vereine (Z. 78); die App-Seite beschränkt auf Vereine aus `deriveUserClubIds`. Die Rules prüfen `clubId`/`assignedClubId` statt `deriveUserClubIds` (Rules kennen `representedClubs` und `clubIds` nicht).
7. **Mehrfachvereine.**
   - UI: `representedClubs` hat Vorrang vor `clubRoles`; `kmVereineFuerNutzer` blendet Vereine mit anderer Rolle (z. B. Mannschaftsführer in B) aus.
   - Rules: nur `clubRoles[clubId]`, `clubId`, `assignedClubId`. Ein Nutzer, der nur über `representedClubs` oder `clubIds` zugeordnet ist, hat in den Rules **keinen** Zugriff, in der Oberfläche schon.
   - `useKMAuth` sagt für Admin und KM-Orga `userClubIds = []` ("alle"), `memberPermissions` ebenso (`allowedClubIds: []` mit `canViewAllClubs`). Aufrufer müssen die leere Liste als "alle" und nicht als "keine" lesen.
   - Die Rules-Funktion `hasAnyClubOrKvRole()` (breit) und `ausrichter_historie`/`email_*` (`clubRoles.values().hasAny(...)` für irgendeinen Verein) prüfen nicht den Verein des Dokuments.
8. **Rules-Cache der Rolle.** `AuthProvider` setzt für `admin@` virtuelle Rechte ohne `platformRole`; Code, der `userAppPermissions.platformRole` abfragt (z. B. `useKMAuth`), erkennt `admin@` nur über `role == 'superadmin'`. Funktioniert, ist aber ein dritter Weg.
9. **`requireRole`** liest `users/{uid}.role`, alle anderen Stellen `user_permissions`. Beide Collections existieren; `users` ist in den Rules vom Nutzer selbst beschreibbar.
10. **Rollenfehler im AuthProvider** meldet "keine gültige Rolle", wenn weder Legacy-Rolle noch `clubRoles` noch `kvRoles` vorhanden sind. Eine reine `kvRole` (String, ohne `kvRoles`) fällt durch diese Prüfung (Z. 166-168 nutzt nur `kvRoles`), obwohl die Rules sie akzeptieren.

## 5. Vorschlag für eine einheitliche Definition

Ziel: **eine** Quelle der Wahrheit pro Frage, nur Datenmodell-Felder, keine festen E-Mails im Code.

1. **Datenmodell vereinheitlichen** (einmalige Migration per Admin-Skript, vorher Backup):
   - `platformRole: 'SUPER_ADMIN'` für alle Admins (auch `admin@`, `stephanie.buenger@gmx.de`, falls gewünscht).
   - `kvRoles: { <kvId>: 'KV_KM_ORGA' | 'KV_WETTKAMPFLEITER' }` statt `kvRole` und `role: 'km_organisator'`.
   - `clubRoles: { <clubId>: 'SPORTLEITER' | 'VORSTAND' | 'MANNSCHAFTSFUEHRER' | 'KASSENWART' | 'SCHRIFTFUEHRER' }` statt `role: 'vereinsvertreter' | 'mannschaftsfuehrer'`. Die Vereinsliste ist **genau** `Object.keys(clubRoles)`; `clubId`, `clubIds`, `assignedClubId` und `representedClubs` entfallen (Übergangszeit: weiter schreiben, nicht mehr lesen).
2. **Zentrale Rechte-Funktionen** in einer Datei (z. B. `src/lib/auth/roles.ts`), reine Funktionen, von Client, Server und Tests genutzt:
   - `isSuperAdmin(p)`: `platformRole == 'SUPER_ADMIN'`.
   - `isKmOrga(p)`: KV-Rolle in (`KV_KM_ORGA`, `KV_WETTKAMPFLEITER`) oder Super-Admin.
   - `clubRole(p, clubId)` und `isClubRole(p, clubId, [...])`.
   - `clubIds(p)`: Schlüssel von `clubRoles`.
   - Aus diesen Funktionen folgen `requireAdmin`, `requireKMAuth`, `requireKMSchreibzugriff`, `useKMAuth`, `derivePermissions` und die Layout-Prüfungen. Die Rules spiegeln dieselben Funktionen (`isSuperAdmin`, `isKmOrgaGlobal`, `isClubManager`).
3. **Rechte-Matrix festlegen** (Entscheidung durch den Verband, dann in der Tabelle oben eintragen):
   - Admin/Super-Admin: alles.
   - KM-Orga/Wettkampfleiter: KM-Stammdaten, alle Meldungen, Startlisten, Ergebnisse.
   - Sportleiter: Verein verwalten, Mannschaften, Ergebnisse, KM melden.
   - Vorstand: Verein verwalten und lesen; KM melden **nur wenn gewollt** (dann Sportleiter und Vorstand in API, UI und Rules gleich behandeln).
   - Mannschaftsführer: Ergebnisse und Mannschaft des eigenen Vereins; kein KM, keine Vereinsdaten.
   - Kassenwart/Schriftführer: nur Lesezugriff auf Vereinsbereich oder aus dem Modell entfernen, wenn nicht benutzt. Wichtig: In `verein/layout.tsx` und `AuthProvider` dieselbe Liste verwenden.
4. **Admin ohne feste E-Mail**: `admin@rwk-einbeck.de` und `stephanie.buenger@gmx.de` bekommen `platformRole: 'SUPER_ADMIN'`. Danach `ADMIN_EMAIL`-Konstanten entfernen. Bis dahin dürfen die E-Mail-Prüfungen bleiben, aber überall gleich lauten (Rules, `requireAdmin`, `admin/layout.tsx`, `AuthProvider`).
5. **Rules angleichen**: Alle Vereinsprüfungen nur noch über `clubRoles[clubId]`; Legacy-Funktionen nach Migration löschen (siehe `FIRESTORE-RULES-VORSCHLAG.md`, Punkt A). Abhängigkeit: Punkt 1 muss vorher abgeschlossen sein, sonst verlieren Altnutzer den Zugriff.
6. **Tests**: Eine Tabelle mit Beispielnutzern (je Rolle, inklusive Mehrfachverein) als Unit-Test für die zentralen Funktionen und als Emulator-Test für die Rules; beide aus derselben Datenliste erzeugen, damit UI, API und Rules nicht mehr auseinanderlaufen.

Offene Fragen an den Betrieb: Darf der Vorstand KM-Meldungen ändern? Sollen KASSENWART/SCHRIFTFUEHRER den Vereinsbereich sehen? Soll `stephanie.buenger@gmx.de` vollen Admin-Zugang haben oder nur KM-Orga?
