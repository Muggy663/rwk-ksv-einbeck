# 📋 Changelog – RWK Einbeck App

Alle Versionen und Änderungen, neueste Version zuerst.

---

## Version 3.6.4 (27.12.2026)
- **Startlisten: Stand 101 und 102 nur für Lichtgewehr und Lichtpistole**: Auf diesen Ständen darf ausschließlich Lichtgewehr, Lichtgewehr 3-stellung, Faszination Lichtgewehr, Lichtpistole und Faszination Lichtpistole geschossen werden. Die KI bekommt das als feste Regel (Licht-Starter sind markiert und sollen 101 und 102 zuerst belegen, damit die normalen Stände für die anderen frei bleiben). Alle anderen Disziplinen stehen nie auf 101 oder 102, auch wenn dort Plätze frei sind. Lichtgewehr und Lichtpistole dürfen auch die normalen Stände nutzen
- **Startlisten: Kontrolle der Stände**: Hält sich die KI nicht an die Regel, verteilt das Tool die Starter in gleicher Reihenfolge neu und sagt es dir. Die Neuberechnung beim Bearbeiten gespeicherter Startlisten hält die Regel ebenfalls ein
- **Startlisten: manuelle Änderungen**: Die Stand-Auswahl bei einem Starter bietet 101 und 102 nur für Licht an. „Verein vorziehen“, das automatische Suchen eines freien Standes und das Verschieben auf einen belegten Stand überspringen 101 und 102 bei allen anderen Disziplinen. Ein Hinweis an der Auswahl erklärt die Regel
---
## Version 3.6.3.1 (27.12.2026)
- **Startlisten: Standauswahl übersichtlicher**: Die Häkchen sind die Auswahl, genau diese Stände bekommt die Startliste. Die Bereichswahl heißt jetzt „Schnellwahl (setzt die Häkchen oben)“, ist abgesetzt und die Knöpfe heißen „Häkchen setzen“, „Alle 1-15“ und „Alle abwählen“. So ist klar, dass es keine zweite Einstellung ist. Der Hilfetext erklärt es
---
## Version 3.6.3 (27.12.2026)
- **Startlisten: Sonderstände 101 und 102 bei der Bereichswahl**: Neben „Von … bis …“ gibt es das Häkchen „101 und 102 dazu“. Für Lichtpunkt und Luftpistole genügt „von 4 bis 9“ plus dieses Häkchen, dann sind Stand 4 bis 9, 101 und 102 gewählt. Verteilt wird erst 4 bis 9, dann 101 und 102, danach beginnt der nächste Durchgang wieder bei Stand 4
- **Startlisten: Bereich bis 102**: Das Feld „bis“ nimmt Werte bis 102 an. „1 bis 102“ ergibt Stand 1 bis 40 plus 101 und 102, die Nummern 41 bis 100 gibt es nicht. Die Kurzform über der Auswahl zeigt es an, z. B. „Stände (8): 4-9, 101, 102“
---
## Version 3.6.2 (27.12.2026)
- **Startlisten: Stände 1 bis 15**: Im Startlisten-Tool und beim Bearbeiten gespeicherter Startlisten gibt es die Stände 1 bis 15 (und 101/102) zum Anhaken, bisher nur 1 bis 9. Für Vereine mit mehr Ständen, z. B. Blasrohr in Dörrigsen mit 11
- **Startlisten: Schnellwahl und freier Start**: Mit „Von … bis …“ markierst du einen ganzen Bereich auf einmal (bis Stand 40), dazu „Alle 1-15“ und „Keine“. Die Stände müssen nicht bei 1 beginnen: Schießt ihr Luftpistole an Stand 4 bis 9, wähle nur 4 bis 9, die Starter werden ab Stand 4 verteilt. Eine Kurzform („Stände (6): 4-9“) und ein Hilfe-Symbol (?) erklären es
- **Startlisten: Fehler bei Ständen ab 4 behoben**: Ändert man im Tool von Hand den Stand eines Starters, bleibt der Durchgang jetzt richtig (er hängt an der Startzeit, nicht an der Standnummer). In den gespeicherten Startlisten rechnen „Verein vorziehen“ und das Verschieben auf einen belegten Stand jetzt mit der gewählten Standliste statt immer ab Stand 1
- **Startlisten: Kontrolle der KI**: Hält sich die KI nicht an die gewählten Stände oder belegt einen Stand zur selben Zeit doppelt, verteilt das Tool die Starter in gleicher Reihenfolge auf die gewählten Stände und sagt es dir
---
## Version 3.6.1 (27.12.2026)
- **Mitglieder: Anmerkung**: Unter dem Namen kann ein Hinweis stehen (gelb, mit ⚠), am PC und auf dem Handy. Beim Bearbeiten gibt es dafür das Feld „Anmerkung“. Nach dem Abgleich mit der Mitcom-Kreisliste steht dort z. B. „Nicht in der Mitcom-Kreisliste … Bitte prüfen“ bei Mitgliedern, die nicht mehr in der Liste stehen, aber im RWK eingetragen sind
- **Mitglieder: mehr Erklärungen**: Hilfe-Symbole (?) an Anmerkung und Verbandsnummer
- **Abgleich mit der Mitcom-Kreisliste (alle 16 Vereine)**: Mitglieds- und Verbandsnummern ergänzt bzw. korrigiert, fehlende Mitglieder angelegt, Namen und Geschlecht nach Mitcom berichtigt, doppelte Einträge zusammengefasst. Wer nicht mehr in der Liste steht und nirgends eingetragen ist, wurde ausgeblendet (wie „Löschen“, wiederherstellbar). KM-Meldungen und Mannschaften blieben unverändert
---
## Version 3.6.0 (27.12.2026)
Fehlerbehebungen nach einer unabhängigen Prüfung des ganzen Projekts.
- **Android-App: Exporte speichern wieder**: PDF, Excel und CSV werden in der App kurz auf dem Server abgelegt und im Browser heruntergeladen, Chrome speichert sie im Download-Ordner. Bisher meldete die App „gespeichert“, obwohl nichts gespeichert wurde. Eine neue App-Version ist dafür nicht nötig. Der Download-Link gilt 15 Minuten
- **Mitcom-Import: richtige Mitgliedsnummer bei Doppelmitgliedern**: Mitcom führt zwei Nummern. Die „Verbandsnummer“ stammt vom Erstverein (z. B. 080010019 für Avendshausen), die Spalte „Mitgliedsnummer“ ist die Nummer im eigenen Verein (80170118 für Einbeck). Die App speichert jetzt beide: Als Mitgliedsnummer gilt die Nummer des eigenen Vereins, die Verbandsnummer des Erstvereins steht bei Doppelmitgliedern zusätzlich darunter (Mitgliederliste und Bearbeiten). Bisher wurde nur die Verbandsnummer gespeichert, deshalb sahen Einbecker die Avendshausener Nummer. Beim nächsten Import werden diese Mitglieder trotzdem sicher erkannt und die Nummer wird als Abweichung zur Bestätigung angezeigt. Doppelmitglieder werden außerdem nicht mehr als „anderer Verein“ übersprungen, geprüft wird nur noch, ob die ganze Datei zum gewählten Verein passt. Im Admin-Import wurde zusätzlich die Vereinsnummer an der falschen Stelle gelesen
- **RWK: Warnung bei möglichem Doppelstart**: Wählst du beim Bearbeiten einer Mannschaft einen Schützen aus, der auch in einem anderen Verein Mitglied ist und dort im selben Jahr schon in derselben Disziplin schießt, steht ein gelber Hinweis mit Verein und Mannschaft daneben. Beim Speichern kommt die Warnung noch einmal. Nach RWK-Ordnung §7 darf ein Schütze pro Disziplin nur für einen Verein starten. Gespeichert wird trotzdem, die Entscheidung trifft der RWK-Leiter. Erkannt wird die Person über Mitglieds- oder Verbandsnummer, sonst über Name und Jahrgang (dann „vermutlich“)
- **Hilfe-Symbole (?) auch per Fingertipp**: Die Erklärungen hinter den Fragezeichen öffnen sich jetzt auch auf Handy und in der App durch Antippen. Beim Bearbeiten einer Mannschaft gibt es zusätzliche Erklärungen zur Schützenauswahl, zu ausgegrauten Schützen und zum Doppelstart
- **Mitgliedsnummer wie in Mitcom**: In der Mitgliederliste steht die Nummer mit führender 0 (080170131). Eingeben kannst du sie mit oder ohne 0
- **Meldefenster öffnen sich nicht mehr ungewollt neu**: Ein geschlossenes RWK-Meldefenster wurde am nächsten Tag automatisch wieder geöffnet und alle bekamen erneut eine Mail. Ein neuer Meldestart in der Zukunft öffnet das Fenster weiterhin automatisch
- **Termine bearbeiten**: Das Datum verrutscht beim Öffnen und Speichern nicht mehr um einen Tag
- **KM-Orga Meldungen**: Die Seite stürzt nicht mehr ab, wenn ein gemeldeter Schütze fehlt. Die Sortierung nach LM funktioniert
- **Startlisten-PDF**: „M“ zählt nur Mannschaften der eigenen Saison. Schützen werden über ihre Kennung zugeordnet, gleiche Namen werden nicht mehr verwechselt, Doppelnamen stimmen. Startzeiten stehen in der richtigen Reihenfolge (9:30 vor 14:00)
- **KM-Mannschaften verschieben**: Ändern zwei Personen gleichzeitig dieselbe Mannschaft, kommt ein Hinweis zum Neuladen, statt dass ein Schütze verloren geht
- **RWK-Einzelrangliste**: Doppelt erfasste Ergebnisse werden wie in der Mannschaftstabelle bereinigt
- **Saisonwechsel**: Mannschaften außer Konkurrenz zählen bei Auf- und Abstieg nicht mehr mit, Gleichstand wird wie in der Tabelle entschieden
- **Handzettel-Erkennung**: Ein Schütze wird nur einmal übernommen, lange Handzettel werden nicht mehr nach 25 Zeilen abgeschnitten, das Geschlecht kommt aus den Stammdaten (wichtig für die Statistik)
- **Schießnachweis**: Zwei gleiche Trainings am selben Tag gehen beim Einlesen einer Sicherung nicht mehr verloren. Einträge vom selben Tag stehen in fester Reihenfolge
- **Kalender-Export**: Termine haben eine feste Kennung (kein Verdoppeln beim erneuten Import), Zeitstempel und Zeilenenden entsprechen der Norm
- **Sicherheit**: Admin-Rechte hängen am Konto, nicht nur an der E-Mail-Adresse. Gesperrte Sitzungen werden bei Admin-Funktionen abgelehnt. Admin-Konten lassen sich nicht löschen. Mails über die App gehen ohne Admin-Rechte nur an den RWK-Leiter und an dich selbst. Eingaben in Mails werden maskiert. Wer seine E-Mail noch nicht bestätigt hat, bleibt nicht angemeldet. KM-Mannschaften und Startlisten sind nur noch angemeldet abrufbar. Schützen-Änderungen über die Schnittstelle werden geprüft
- **Kleinigkeiten**: Die Jahreszahl im Footer springt am 1. Januar von selbst um (bisher erst beim nächsten Update). Die Winter-Deko wechselt auch bei lange offener Seite den Tag, der Test-Filter bei den Vereinen in Terminen trifft nur noch echte Testeinträge
---
## Version 3.5.5 (27.12.2026)
- **Startlisten-PDFs einheitlich**: Das PDF beim Erstellen im Startlisten-Tool und das PDF einer gespeicherten Startliste kommen jetzt aus derselben Vorlage und sehen gleich aus (Titelseite, Seitenkopf, Startband mit Uhrzeit, Tabelle)
- **Startlisten-PDFs immer einzeilig**: Lange Vereinsnamen, Altersklassen oder Namen (z. B. „SSC Avendshausen e.V.“, „Schüler II weiblich“) brechen nicht mehr in eine zweite Zeile um. Die Spalten sind nach den längsten echten Einträgen aufgeteilt, und nur ein zu langer Eintrag wird etwas kleiner geschrieben. Alle Zeilen sind gleich hoch
- **Gespeicherte Startlisten: zuletzt erstellte oben**: Die Übersicht sortiert nach Erstellungszeitpunkt (Datum und Uhrzeit), die neueste Startliste steht ganz oben. Bisher wurde nach Wettkampfdatum sortiert, bei mehreren Listen für denselben Tag in zufälliger Reihenfolge
- **Gespeicherte Startlisten auf dem Handy**: Buttons, Änderungswünsche, Vereins-Management und Suche sind für kleine Bildschirme neu angeordnet und gut antippbar. Die Starterliste beim Bearbeiten lässt sich seitlich wischen, statt zusammengequetscht zu werden. Am Computer bleibt alles wie gewohnt
- **Versionsnummer ohne „_w“**: Die Winter-Edition schaltet sich zum 6. Januar selbst ab, die Versionsnummer trägt den Zusatz deshalb nicht mehr
---
## Version 3.5.4_w (27.12.2026)
- **KM-Orga: Meldungen nach Disziplin sortiert**: Unter „Alle Meldungen“ stehen die Meldungen jetzt wie in der Übersicht der Sportleiter nach Disziplin (SpO-Nummer, z. B. 1.10, 1.11, 2.10, 12.10) und innerhalb einer Disziplin nach Nachname und Vorname. Die Spalte „Disziplin“ sortiert ebenfalls nach SpO-Nummer
- **KM-Orga: Übersicht „Meldungen nach Disziplinen“**: Über der Liste steht die Anzahl der Meldungen je Disziplin mit Gesamtzahl. Sie berücksichtigt die Filter, mit gewähltem Verein also nur dessen Meldungen
---
## Version 3.5.3.3_w (26.12.2026)
- **Registrierung mit Sicherheitsabfrage**: Wer sich neu registriert, setzt jetzt das Häkchen „Ich bin kein Roboter“. Der Server prüft die Abfrage bei Google. Ohne gültige Abfrage gibt es keine Schießnachweis-Rechte und keine Info-Mail, das angelegte Konto wird wieder entfernt. Bestehende Konten und die Anmeldung sind nicht betroffen. Anlass waren drei automatisch angelegte Testkonten, die gelöscht wurden
- **Schützen anlegen nur mit Berechtigung**: Über die Schnittstelle dürfen nur noch Admin, KM-Orga und Sportleiter Schützen anlegen, Sportleiter nur für den eigenen Verein
- **Termine aufräumen nur durch den Admin**: Die Schnittstelle, die alte Termine löscht, darf nur noch der Admin auslösen. Das nächtliche Aufräumen läuft unverändert weiter
---
## Version 3.5.3.2_w (23.12.2026)
- **Drag and drop auch für die KM-Orga**: Unter „Mannschaften verwalten“ ziehen KM-Orga und Admin Schützen von einer Mannschaft in eine andere desselben Vereins und derselben Disziplin, auch nach dem Meldeschluss. Daneben gibt es das Auswahlfeld „Verschieben …“. Eine überfüllte Mannschaft (4 statt 3 Schützen) wird rot markiert. Passt die Altersklasse nicht, gibt es für die Orga nur einen Hinweis. Beide beteiligten Mannschaften werden fest
---
## Version 3.5.3.1_w (23.12.2026)
- **Hinweis zur Mannschaftsbildung beim Melden**: Im Meldeformular der KM steht oben ein Hinweis, dass gemeldete Schützen nicht von selbst in eine Mannschaft kommen und die Mannschaften danach gebildet werden müssen. Der Button „Zu den Mannschaften“ führt direkt dorthin. Auch die Bestätigung nach dem Speichern einer Meldung erinnert daran
---
## Version 3.5.3_w (23.12.2026)
- **Schützen per Drag and drop zwischen Mannschaften verschieben**: In den KM-Mannschaften ziehst du einen Schützen auf eine andere Mannschaft desselben Vereins und derselben Disziplin. Auch aus „Noch ohne Mannschaft“ in eine Mannschaft und zurück geht das. Auf dem Handy gibt es neben jedem Schützen ein Auswahlfeld „Verschieben …“
- **Überfüllte Mannschaften werden rot markiert**: Zieht man einen Schützen in eine volle Mannschaft, hat sie danach 4 statt 3 Schützen. Die Karte zeigt dann eine rote Warnung, damit niemand vergisst, einen Schützen wieder herauszunehmen. Mehr als 4 Schützen sind nicht möglich. Die Mannschaftsregeln (Verein, Meldung, Altersklasse, Meldeschluss) gelten wie beim Bearbeiten, und beide beteiligten Mannschaften werden fest
- **Vereinsfilter bei „Mannschaften verwalten“ (KM-Orga und Admin)**: Die Mannschaften lassen sich nach Verein filtern. Vereine mit Mannschaften sind wie bei „Alle Meldungen“ mit einem Haken markiert
---
## Version 3.5.2_w (20.12.2026)
- **KM-Übersicht nach Disziplin sortiert**: Die Meldungen stehen jetzt nach Disziplin geordnet (nach SpO-Nummer, z. B. 1.10, 1.11, 2.10, 12.10), innerhalb einer Disziplin nach Nachname und Vorname. Die Statistik „Meldungen nach Disziplinen" hat dieselbe Reihenfolge
- **Mannschaften bei Schnellfeuer-, Sport- und Standardpistole**: Olympische Schnellfeuerpistole (2.30), KK-Sportpistole (2.40) und Standardpistole (2.60) bilden jetzt je eine Mannschaftsgruppe „Herren I-V" und „Damen I-V" (vorher ohne Herren V und Damen V, bei 2.30 und 2.60 gemischt). Bereits gebildete Mannschaften dieser Disziplinen sollte der Sportleiter vor Meldeschluss neu generieren
---
## Version 3.5.1_w (20.12.2026)

- **Senioren VI in den Auflage-Mannschaften**: Bei Luftgewehr Auflage und Luftpistole Auflage bilden Senioren III bis VI (männlich und weiblich) eine gemeinsame Mannschaftsgruppe („Senioren III-VI gemischt“). Bisher endete sie bei Senioren V, Senioren VI blieben ohne Mannschaft
- **Spenden-Hinweis im Schießnachweis weiter oben**: Er steht jetzt in einer eigenen Karte direkt unter den Kacheln (vorher ganz unten, wo auf dem Handy kaum jemand hinscrollt). Der Hinweis lautet „Spendier mir eine Dose Diabolos“ statt Kaffee, denn Koffein macht Schützen laut Studien eher schlechter

---

## Version 3.5.0_w (20.12.2026)

Großes Update für die Kreismeisterschaft (KM), die Mitgliederverwaltung und die Rückmeldungen in der ganzen App.

**Überall Bestätigungen: Du siehst, was passiert ist**
- Nach fast jeder Aktion blendet die App jetzt eine Meldung ein: gespeichert, gelöscht, gesendet, heruntergeladen, abgemeldet, Passwort geändert, Termin angelegt, Mitglied gespeichert, Mannschaft gebildet, Import fertig (mit Anzahl) und vieles mehr. Meldungen nennen konkret, was gemeint ist (Name, Anzahl, Ziel)
- Klappt etwas nicht, steht der Grund in einfachen Worten da und was du tun kannst (vorher stand oft nichts oder nur „Fehler“). Mehrere stille Fehler sind aufgedeckt: z. B. meldete die Altersklassen-Seite „Gespeichert“, obwohl der Server abgelehnt hatte
- Abmelden zeigt „Du wurdest abgemeldet“, Dokument-Download und Dateierstellung (PDF, Excel, CSV) werden bestätigt, das Feedback-Formular lädt erst nach 2 Sekunden neu, damit die Bestätigung sichtbar bleibt (und lässt sich in der Zeit nicht doppelt absenden)
- Nach dem Abmelden springt die nächste Anmeldung am selben Gerät nicht mehr auf die zuletzt offene Seite der vorherigen Person

**KM-Mannschaften**
- **Automatisch bilden mit Vorschau**: Du siehst zuerst, welche Mannschaften entstehen, welche ersetzt werden, welche fest bleiben und wer ohne Mannschaft bleibt (mit Grund). Erst „Übernehmen“ speichert, und zwar genau die gezeigte Vorschau. Es wird nur der gewählte Verein neu gebildet, nur in aktiven Saisons. Entsteht keine neue Mannschaft, wird nichts gelöscht. Ersetzte oder gelöschte Mannschaften werden vorher in einem Papierkorb gesichert
- **Wer ins Team kommt**: Schützen mit VM-Ergebnis zuerst (höchstes zuerst), alle anderen danach in einer festen, nachvollziehbaren Reihenfolge. Der Sportleiter kann danach von Hand ändern
- **Bearbeiten wie beim Bilden**: Hinzufügen und Tauschen folgt denselben Mannschaftsregeln wie das automatische Bilden. Vorher wurde ein gerade entfernter Schütze oft nicht mehr angeboten. Bei vollen Mannschaften steht ein Hinweis da. Von Hand geänderte Mannschaften werden automatisch „fest“ und werden nicht überschrieben. Mit „Lösen“ gibst du sie wieder frei
- **Der Server prüft mit**: höchstens 3 Schützen, richtiger Verein, Meldung vorhanden, nicht in einer anderen Mannschaft derselben Disziplin, passende Gruppe (KM-Orga und Admin dürfen davon abweichen, mit Hinweis)
- **Nach dem Meldeschluss** ändert nur noch die KM-Orga Mannschaften. Dazu gibt es einen gelben Hinweis, und die Knöpfe sind gesperrt. Sportleiter sehen nur aktive Saisons
- **Noch ohne Mannschaft**: neue Liste mit Grund (Gruppe zu klein, keine Mannschaftswertung, keine Regel). Schützen ohne Meldung oder ohne Datensatz stehen rot in der Mannschaft und lassen sich entfernen
- **Meldung löschen**: Steht der Schütze noch in einer Mannschaft, fragt die App nach und entfernt ihn auf Wunsch gleich dort mit. Vorher blieb er als „Geist“ in der Mannschaft
- Klarere Texte: „KI“ gibt es nicht mehr, die Anleitung beschreibt das echte Verhalten, bei Ladefehlern erscheint „Erneut versuchen“ statt „Noch keine Mannschaften“
- **KM-Orga/Admin: „Mannschaften verwalten“** kann jetzt bearbeiten, fest setzen, löschen und neue Mannschaften für jeden Verein anlegen (vorher nur Anzeige)

**KM-Meldungen und Ergebnisse**
- **VM-Ergebnis mit Zehnteln**: Komma oder Punkt (z. B. 387,5), höchstens eine Nachkommastelle, mit Prüfung gegen die mögliche Ringzahl. Gilt auch beim Bearbeiten in der Übersicht und in der KM-Orga (dort wurde 387,5 bisher zu 387)
- **KM-Ergebnisse und David21 abgeschaltet**: Das Eintragen und Importieren von KM-Ergebnissen sowie David21 sind deaktiviert (der alte Import schrieb nichts und meldete trotzdem Erfolg). Die Seiten zeigen einen Hinweis, das VM-Ergebnis trägst du weiter beim Melden ein
- **Altersklasse bleibt aktuell**: Ändern sich Geburtsjahr oder Geschlecht eines Mitglieds, werden die Altersklassen der Meldungen in aktiven Saisons neu berechnet. Die App warnt, wenn ein Schütze dadurch nicht mehr zu seiner Mannschaft passt
- **Meldeschluss zuverlässiger**: Er muss als vollständiges Datum eingetragen sein. Konnte die Saison nicht geprüft werden, wird für Sportleiter abgelehnt statt die Frist zu überspringen. Banner, Erinnerungen und Server rechnen denselben Kalendertag (bis 23:59 Uhr deutscher Zeit)
- **Keine festen Jahreszahlen mehr**: Jahr und Meldungs-Collection kommen aus der Saison. Eine neue Saison (auch 2031 oder später) funktioniert ohne Änderung am Programm, ein automatischer Test wacht darüber

**Mitglieder**
- **Mitcom-Import mit Bestätigung**: Vorab siehst du pro Mitglied alle Abweichungen (alt → neu), entscheidest je Feld „übernehmen“ oder „überspringen“ und bestätigst gelöschte Mitglieder und unklare Zuordnungen einzeln. Zuordnung nach Name und Geburtsjahr, gleichnamige Mitglieder werden nicht mehr vermischt. Ohne Vereinsnummer ist der Import für Sportleiter gesperrt. Geburtsjahre ab 2020 (Kinder) werden nicht mehr abgelehnt
- **KM-Altersklassen in der Liste** (Freihand und Auflage für die aktive Saison) statt der RWK-Berechnung
- **Rechte**: Sportleiter bearbeiten nur Vereine, in denen sie ausdrücklich Sportleiter sind. Mannschaftsführer tragen nur RWK-Ergebnisse ein. Sie sehen im Dashboard nur RWK und Schießnachweis (keine Kacheln für Mitglieder und Kreismeisterschaft), und der Rundgang im RWK-Bereich erwähnt für sie keine Mitgliederpflege mehr

---

## Version 3.4.4_w (11.12.2026)
**Schießnachweis: Speichern bei schwachem Netz (Schießstand im Keller)**
- **📱 Nichts geht mehr verloren**: Ein Eintrag wird zuerst auf dem Gerät gesichert und dann übertragen. Antwortet der Server nicht innerhalb von 20 Sekunden, bleibt er gesichert („Auf dem Gerät gesichert“) und wird automatisch nachgereicht, sobald wieder Netz da ist oder die App wieder geöffnet wird. Bisher drehte „Speichere …“ bei schwachem Netz endlos. In der Übersicht steht dann „X Einträge noch nicht übertragen“ mit „Jetzt übertragen“, in der Liste ein Hinweis am Eintrag
- **Keine Doppel**: Jeder Eintrag hat ab dem Öffnen des Formulars eine feste Kennung; erneutes Tippen auf „Speichern“ oder Nachreichen legt ihn nicht doppelt an. Doppeltipp ist gesperrt
- **„Seite kann nicht geöffnet werden“ behoben**: Nach dem Bearbeiten lud die Seite sich vom Server komplett neu; bei schwachem Netz scheiterte das und Safari zeigte diese Meldung. Die Übersicht wird jetzt vorab geladen, und nach einem Update wird nur noch automatisch neu geladen, wenn der Server erreichbar ist
- **Schneller**: Beim Speichern entfällt eine zusätzliche Serverabfrage, Übersicht und letzte Einträge laden nur noch einmal
- **Scheibenfoto und Ausdruck**: Fotos werden vor dem Hochladen verkleinert (bisher volle 12–48 Megapixel, das lud bei schwachem Netz ewig und konnte den Safari-Tab abstürzen lassen); die Drehung des Fotos bleibt erhalten
- Fehlermeldungen nennen den Grund; Ergebnisse mit Komma (iPhone-Tastatur) werden richtig gelesen
- Ändern legt einen inzwischen gelöschten Eintrag nicht wieder an; Löschen funktioniert auch für noch nicht übertragene Einträge

**Schießnachweis: kürzerer Ablauf**
- **💾 Speichern direkt beim Ergebnis**: Nach der Eingabe bzw. KI-Erkennung steht „Eintrag speichern“ sofort da, unten am Bildschirm festgeheftet (verschwindet auch bei langen Schusslisten nicht). Ort, Notizen, Waffe und Munition sind optional über einen eigenen Knopf erreichbar. Bisher: „Übernehmen“ → „Weiter“ → „Eintrag speichern“ in einem vierten Schritt
- **🤖 KI-Erkennung ohne „Übernehmen“**: Erkannte Schüsse (Scheibenfoto und Ausdruck) werden sofort übernommen und bleiben zum Korrigieren sichtbar. Bisher verschwand die Liste nach „Übernehmen“, und ohne diesen Knopf blieb „Weiter“ gesperrt. Korrekturen einzelner Schüsse werden jetzt zuverlässig übernommen, auch mit Komma
- **🧠 Letzte Angaben gemerkt**: Kategorie, Disziplin, Schusszahl, Art (Training/Wettkampf), Ort, Waffe und Munition sind beim nächsten Eintrag schon ausgefüllt
- **📷 Eingabe übersteht Neuladen**: Schließt iOS den Tab während die Kamera offen ist und lädt ihn danach neu, ist die angefangene Eingabe (bis 30 Minuten) noch da – mit derselben Kennung, also ohne Doppel
- Behoben: „Löschen“ im Datumsfeld auf dem iPhone ließ die Bearbeiten-Seite abstürzen; ein neuer Eintrag hatte nach Mitternacht noch das Datum vom Vortag; Löschfehler nennen den Grund; „Erneut versuchen“ nach einem Ladefehler lädt wirklich neu

**Schießnachweis: komplett überarbeitet**

- **🎯 Ein einheitliches Ergebnis**: Ganze Ringe und Zehntel wurden je nach Weg (Assistent, Bearbeiten, alte Einträge) unterschiedlich gespeichert, dadurch zeigten Liste, Details, Statistik und PDF teils verschiedene Werte. Jetzt gilt überall dieselbe Regel; alte Einträge werden beim Lesen richtig gedeutet und beim nächsten Speichern vereinheitlicht. Unmögliche Ergebnisse (mehr als 10 bzw. 10,9 pro Schuss, Kommazahl bei ganzen Ringen) werden abgelehnt
- **📅 Datum ohne Verrutschen**: Einträge werden als Kalendertag gespeichert und verschieben sich nicht mehr durch Zeitzone oder Uhrzeit um einen Tag
- **📊 Statistik je Disziplin und Schusszahl**, Durchschnitt pro Schuss, Anzahl Schießtage
- **📄 PDF-Nachweis**: Schießtage statt Einzeleinträge, Zeitraum-Vorlagen (z. B. letzte 12 Monate), Vorschau des KI-Textes vor dem Druck. An die KI werden keine WBK-Nummer und keine Adresse mehr geschickt
- **💾 Sicherung**: JSON-Sicherung und -Wiederherstellung mit Bericht (neu / schon vorhanden / fehlerhaft), keine Doppel beim erneuten Einspielen; CSV-Import liest Zehntel und mehrzeilige Notizen richtig
- **✏️ Bearbeiten wie beim Neuanlegen**: gleiche Eingabe, gleiche Prüfungen, Warnung bei ungespeicherten Änderungen
- **📋 Liste**: Filter, Löschen wirkt sofort und wird bei Fehler zurückgenommen
- **🔐 Anmeldung**: Alle Schießnachweis-Seiten zeigen ohne Anmeldung einen klaren Hinweis; nach der Anmeldung geht es zurück zur aufgerufenen Seite
- Assistent: „Zurück“ löscht keine Eingaben mehr, eine eigene Schusszahl bleibt erhalten, eine geleerte Serie leert auch das Ergebnis; durchgehend Ansprache mit „du“
- **🎯 Ganze Ringe immer je Schuss**: Bei Zehntel-Disziplinen zählt jeder Schuss nur seinen ganzen Ring (10,5 = 10), die ganzen Ringe sind die Summe davon. Bisher wurde bei einer Serie, die nur als Zehntel-Summe erfasst war, die Summe abgerundet (z. B. 312,4 → 312, richtig wäre je nach Schüssen z. B. 300). Bei Zehntel-Disziplinen werden Serien deshalb nur noch mit Einzelschüssen erfasst; ist nur eine Zehntel-Summe bekannt (alter Eintrag, Import), wird nichts mehr abgerundet, sondern „ganze Ringe fehlen“ angezeigt und beim Speichern bzw. Import danach gefragt. In der Datenbank gab es keinen betroffenen Eintrag
- Bearbeiten: Auch Zurück-Wischen auf dem iPhone und die Zurück-Taste fragen bei ungespeicherten Änderungen nach
- Entwurf und gemerkte Angaben gelten je Nutzer (geteiltes Gerät)
- PDF: Passt der Begleittext nicht mehr zur gewählten Auswahl (z. B. Zeitraum geändert), wird vor dem Druck nachgefragt
- Statistik startet mit „Alle“, wenn es in den letzten 12 Monaten keine Einträge gibt; die Übersicht zeigt Einträge auch, wenn keine Schusszahl erfasst ist; CSV-Import erkennt die Zeichenkodierung zuverlässiger

---

## Version 3.4.3_w (09.12.2026) 🎄 Winter-Edition
- **❄ Schneefall** über der ganzen App (auf dem Handy weniger Flocken, pausiert im Hintergrund, startet erst nach dem Laden der Inhalte, fängt keine Klicks ab)
- **💡 Blinkende Lichterkette** an der Kopfleiste und **🎅 Weihnachtsmütze** auf dem Logo der Startseite
- **🎄 Grußkarte auf der Startseite**, die mit dem Datum wechselt: Adventszeit mit Countdown bis Heiligabend (1.–23.12.), Frohe Weihnachten (24.–26.12.), Guten Rutsch mit Countdown (27.–31.12.), Frohes neues Jahr (1.–6.1.)
- Schaltet sich nach deutscher Zeit selbst ein und am 7. Januar wieder aus, kein Ausbau nötig. Schnee und Lichter lassen sich mit dem ❄-Knopf in der Kopfleiste (neben Hell/Dunkel) aus- und einschalten (wird gemerkt); bei „Bewegung reduzieren“ im Gerät gibt es keinen Schnee. Nicht im Ausdruck
- Vorschau für Tests: `?winter=advent`, `weihnachten`, `silvester`, `neujahr` oder `aus` an die Adresse hängen (gilt bis der Tab geschlossen wird)

---

## Version 3.4.2 (08.12.2026)
- **💬 Meldungen werden angezeigt**: Die kleinen Hinweis- und Fehlermeldungen (z. B. „Ergebnis hinzugefügt“, „Ergebnis existiert bereits“, „Ungültige Ringzahl“, „Gespeichert“) wurden seit langer Zeit nirgends in der App angezeigt, die Anzeige arbeitete mit einer fest leeren Liste. Dadurch wirkte es z. B. bei „Zur Liste hinzufügen“ so, als passiere nichts, wenn die Eingabe abgelehnt wurde. Jetzt erscheinen die Meldungen (Handy oben, PC unten rechts, nicht unter Notch oder Home-Indikator) und schließen sich nach einigen Sekunden
- **👤 Ergebniseingabe: falscher Schütze intern gewählt**: Nach der Wahl des Durchgangs wurde automatisch der erste Schütze gewählt, bevor die gespeicherten Ergebnisse geladen waren. Hatte dieser schon ein Ergebnis, verschwand er aus der Liste, blieb aber intern gewählt, während das Feld einen anderen Namen zeigte. „Zur Liste hinzufügen“ lehnte dann mit „<anderer Schütze> hat bereits ein Ergebnis“ ab. Die Auswahl passt sich jetzt immer der angezeigten Liste an (Fehler seit 3.3.11)
- Ergebniseingabe: Beim Eintippen der Ringzahl erscheinen keine Warnungen mehr (kamen jetzt, wo Meldungen sichtbar sind, bei jeder Ziffer doppelt). Die Ringzahl wird weiterhin beim „Zur Liste hinzufügen“ geprüft

---

## Version 3.4.1 (08.12.2026)
- **🔢 Luftdruck wieder mit 5 Durchgängen**: In 3.4.0 wurden Luftdruck-Tabellen, Ergebniseingabe, Statistik und Saisonwechsel fälschlich auf 4 Durchgänge begrenzt (Grundlage war ein alter, falscher FAQ-Text). Dadurch fehlte in den Tabellen der 5. Durchgang samt seinen Ringen in der Summe, und er ließ sich nicht eintragen. Jetzt gelten für Luftdruck und Kleinkaliber wieder je 5 Durchgänge. Gespeicherte Ergebnisse waren nicht betroffen
- „Fehlende Ergebnisse“ (Admin) rechnete schon länger bei Luftdruck mit 4 Durchgängen, jetzt ebenfalls 5. FAQ-Text korrigiert

---

## Version 3.4.0 (08.12.2026)
Großes Stabilitäts- und Sicherheits-Update nach einer Prüfung der gesamten Anwendung.

**Schlechte Verbindung (vor allem iPhone)**
- **📶 Keine leeren oder falschen Anzeigen mehr**: Bei fehlender Verbindung lieferte die Datenbank leere Listen statt eines Fehlers. Jetzt laden Startseite, Termine, Meldefrist-Banner, Vereine, Dokumente, Ligalisten, Statistik, Schießnachweis, KM-Seiten, Vereins- und Admin-Seiten direkt vom Server, versuchen es bei Störungen mehrmals und zeigen sonst „Konnte nicht geladen werden – Erneut versuchen“. Ein Hinweis „Schwache Verbindung“ erscheint, wenn Anfragen scheitern
- **🔑 Berechtigungen bei schlechtem Netz**: Statt „Zugriffsproblem, bitte Administrator kontaktieren“ erscheint bei Verbindungsproblemen eine Meldung mit „Erneut versuchen“. Der KM-Orga-Bereich schickt beim Neuladen nicht mehr fälschlich auf die Startseite
- **⏱ Zeitlimit für Server-Anfragen**: Anfragen hängen nicht mehr endlos (Standard 20 Sekunden, KI-Funktionen 90 Sekunden)
- **🧯 Fehlerseite mit „Neu laden“**: Stürzt eine Seite ab oder fehlen nach einem Update Programmteile, erscheint eine Seite mit „Erneut versuchen“ und „Neu laden“ statt einer leeren Seite. Nach einem Update wird einmalig automatisch neu geladen

**Ergebniseingabe**
- **💾 Zwischenliste wird auf dem Gerät gesichert**: Noch nicht gespeicherte Ergebnisse gehen bei automatischer Abmeldung, Sperren des iPhones oder App-Neustart nicht mehr verloren und werden beim nächsten Öffnen wiederhergestellt
- **👆 Kein doppeltes Speichern**: Der Speichern-Knopf ist ab dem ersten Tippen gesperrt
- ~~Durchgänge je Liga: bei Luftdruck nur 4 Durchgänge~~ (falsch, in 3.4.1 zurückgenommen)
- Nach dem Speichern überschreibt die verspätete Aktualisierung nicht mehr die Mannschaftsliste einer inzwischen gewählten anderen Liga

**Daten können nicht mehr versehentlich verloren gehen**
- **Mannschaft bearbeiten (Verein)**: Bei schlechter Verbindung konnte das Speichern alle Schützen aus der Mannschaft entfernen. Jetzt wird der Dialog gesperrt, wenn die Schützen nicht geladen werden konnten, und es werden nur die tatsächlich geänderten Schützen hinzugefügt oder entfernt
- **Mannschafts-Umbau und Ersatzschützen**: Ergebnisse werden vor dem Umbau sicher geladen, alle Änderungen in einem Schritt geschrieben (kein halber Zustand), Ersatzschützen-Ergebnisse kommen aus der richtigen Saison-Sammlung
- **Admin**: Benutzerverwaltung überschreibt keine Berechtigungen mehr komplett und speichert die Rolle je Verein; Team-Bereinigung, Saisonwechsel und Mitglieder-Import prüfen gegen den Server, zeigen vorher eine Vorschau und brechen bei unplausiblen Daten ab; Saisonwechsel legt keine doppelten Saisons an; Ergebnisse bearbeiten meldet nicht mehr „gelöscht“, wenn nichts gelöscht wurde, und verhindert doppelte Ergebnisse im selben Durchgang; Schützen löschen läuft über die Server-Schnittstelle
- **Tabellen**: Eine öffentliche Tabellenseite legt keine Schützen mehr in der Datenbank an; PDF-Exporte werden nicht mehr mit fehlenden Einzelschützen als „erstellt“ gemeldet; 0 Ringe zählen als gültiges Ergebnis (Handzettel, fehlende Ergebnisse)

**Kreismeisterschaft**
- **Meldungen**: Fehlgeschlagene Meldungen werden einzeln mit Grund angezeigt und bleiben in der Liste, statt still zu verschwinden; Meldungen ohne Startberechtigung lassen sich nicht abschicken; doppelte Meldungen durch gleichzeitiges Senden sind ausgeschlossen
- **KM-Orga**: Bearbeiten, Löschen und Verschieben von Meldungen funktionieren wieder und melden Fehler (Bearbeiten scheiterte bisher still). Beim Verschieben wird die Altersklasse im Zieljahr neu berechnet
- **David21-Export**: rechnet mit dem Jahr der Saison statt fest mit 2026 und erfindet keine Ersatzdaten mehr; bei fehlenden Angaben kommt eine Liste der betroffenen Starter
- **Startlisten-Tool**: überschreibt eine gespeicherte Startliste nur noch bei gleichem Datum und gleichen Disziplinen und nur nach Rückfrage
- **Mannschaften generieren**: nennt übersprungene Schützen mit Grund und arbeitet auch bei vielen Mannschaften zuverlässig
- Anzeigen von Altersklassen nutzen überall die gespeicherte bzw. aus der Datenbank berechnete Klasse statt eigener fest eingebauter Tabellen. Die doppelte, wirkungslose Seite „Mannschaftsregeln“ unter /km ist entfernt (maßgeblich bleibt KM-Orga > Mannschaftsregeln)

**Statistik**
- „Alle Ligen“ wertet alle Disziplinen aus (bisher nur Kleinkaliber), Kennzahlen beruhen auf allen Mannschaften statt nur den besten 8, Diagrammachsen passen sich an, Trends und Prognosen nur bei ausreichender Datengrundlage; die saisonübergreifende Suche lädt nicht mehr alle Schützen

**Sicherheit**
- Entfernt: die ungenutzte Route für Bestätigungs-Mails (Bestätigungs-Mails verschickt Firebase selbst) und der funktionslose Resend-Webhook
- Server-Schnittstellen ohne Anmeldung abgesichert (u. a. Schützen ändern/löschen, Dokumente, Datei-Upload, E-Mail-Versand, KI-Funktionen, Admin- und Diagnose-Routen, Ersatzschützen); Uploads werden auf Dateityp und Größe geprüft; Begrenzung der Anfragen je Nutzer bzw. Gerät; Erinnerungs-Mails gehen als Blindkopie. Ungenutzte und unsichere Routen und Werkzeuge wurden entfernt
- Vorschläge für strengere Datenbank-Regeln (`docs/FIRESTORE-RULES-VORSCHLAG.md`) und eine Übersicht der Rollen und Rechte (`docs/ROLLEN-UND-RECHTE.md`). Die Datenbank-Regeln selbst sind unverändert und müssen gesondert in Firebase veröffentlicht werden

**Statistik-Kennzahl**
- „Ø Team-Ringe“ heißt jetzt „Ø Mannschaft je Durchgang“ und zeigt das mittlere Mannschaftsergebnis pro Durchgang. Bisher war es der Schnitt pro Schütze. Gerechnet wird genau wie in der RWK-Tabelle: doppelte Ergebnisse entfernt, Ersatzschützen berücksichtigt, beste 3 je Durchgang, nur vollständige Durchgänge. Einzelwertungen und Mannschaften außer Konkurrenz zählen nicht mit

**Handy-Darstellung und Leistung**
- Die App-Hülle gilt jetzt für alle Touch-Geräte (auch iPhone im Querformat und iPad); Einrückungen für Notch und Home-Indikator werden nur noch einmal angewendet; Drucken schneidet nicht mehr nach einer Seite ab
- Buttons, Links und Eingabefelder werden auf dem Handy nicht mehr pauschal vergrößert (Kalender und Symbol-Buttons passen wieder); Meldungen erscheinen über Dialogen; Eingabefelder werden beim Antippen über die Tastatur geschoben
- Die App rendert nicht mehr jede Sekunde komplett neu (Abmelde-Countdown), und mehrere Hintergrund-Beobachter, die lange Listen bremsten, sind entfernt oder gedrosselt
- Die automatische Abmeldung nach 10 Minuten greift jetzt zuverlässig und führt nach dem erneuten Anmelden zur vorherigen Seite zurück

**iPhone und Safari**
- **⌨ Tastatur**: iOS verschiebt beim Öffnen der Tastatur die ganze Seite und setzt sie nicht immer zurück, dadurch verschwand die Kopfleiste. Die Seite wird jetzt nach jedem Feldwechsel zurückgesetzt, das angetippte Feld wird im Inhaltsbereich über die Tastatur geschoben. Felder in Dialogen behalten das iOS-Verhalten
- **📐 Homescreen-App**: Beim Kaltstart war die App unten zu kurz, und nach dem ersten Schließen der Tastatur blieb sie manchmal zu kurz. Beides wird jetzt ausgeglichen, auch nach dem Drehen. Dialoge passen sich der sichtbaren Höhe an
- **↩ Seitenwechsel**: Eine neue Seite beginnt wieder oben (bisher blieb die Scroll-Position der vorigen Seite stehen)
- **📄 PDF- und Excel-Dateien**: In der Homescreen-App öffnet sich jetzt das Teilen-Menü (Sichern in Dateien, Mail, Drucken). Bisher passierte dort oft nichts oder es öffnete sich eine leere Seite. Betrifft Tabellen-PDFs, Urkunden, Handzettel, Start- und Meldelisten, Startgelder, KM-Ergebnisse und Excel-Exporte. In der Android-App gehen diese Exporte jetzt ebenfalls über das Teilen-Menü
- **📷 HEIC-Fotos**: Fotos im iPhone-Format HEIC werden vor dem Hochladen in JPEG umgewandelt (Handzettel-Erkennung, Scheiben-Scanner, Ausdruck-Import, KM-Ergebnis-Import). Bisher lehnte der Server sie ab
- **🔤 Kein Zoomen beim Antippen**: Auch Auswahllisten haben jetzt 16 px Schrift; die Schrift wird beim Drehen nicht mehr automatisch vergrößert
- Safari-Sonderregeln entfernt, die responsive Ansichten (z. B. „nur auf großen Bildschirmen“) und Drehungen von Pfeilen aushebelten und auf iOS die Schreibmarke in Eingabefeldern versetzen können
- Installations- und Offline-Hinweise liegen nicht mehr unter Notch oder Home-Indikator; Anmerkungen zu KM-Meldungen lassen sich antippen (bisher nur mit Maus sichtbar)

**Weitere Korrekturen**
- Ergebniseingabe: Eine gesicherte Zwischenliste wird nicht mehr gelöscht, wenn die Stammdaten nicht geladen werden konnten. Gehört sie zu einer abgeschlossenen Saison, wird sie getrennt aufbewahrt statt bei der nächsten Eingabe überschrieben
- Mannschaften generieren: In Verein/Disziplin-Kombinationen, in denen Schützen wegen fehlender Daten (Disziplin, Altersklasse) übersprungen wurden, werden keine Mannschaften ersetzt oder neu angelegt
- **📧 Benachrichtigung bei KM-Meldungen**: Die Mail an den RWK-Leiter kam nie an (der Versand lief auf dem Server über einen Weg, der nur im Browser funktioniert). Jetzt geht je Absenden eine Sammel-Mail mit Verein, Schütze, Disziplin, Altersklasse, LM, VM-Ringen und Anmerkung raus. Scheitert sie, sieht der Sportleiter einen Hinweis; die Meldungen bleiben gespeichert
- **📧 Abgelehnte Mails werden erkannt**: Lehnte der Mail-Dienst eine Mail ab (z. B. Limit, ungültige Adresse), galt das bisher als Erfolg. Betrifft Passwort-Reset, Bestätigungs-Mails, Ausbildung, Erinnerungen und den Mail-Versand. Bei der Ausbildungs-Anmeldung kommt die Info an den Ausbilder auch dann an, wenn die Bestätigung an den Teilnehmer scheitert
- **iPhone**: Termine (.ics) und Diagramme als Bild gehen in der Homescreen-App über das Teilen-Menü; ist der Fingertipp durch eine längere Erzeugung verbraucht, erscheint unten „Teilen / Sichern“. Mehrere Dateien hintereinander (z. B. Urkunden) kommen nacheinander. Drucken in Admin > Handzettel ohne Popup-Fenster. „Zurück“ führt wieder an die vorherige Stelle der Seite
- **Ergebniseingabe**: Hinweis, dass die Zwischenliste 24 Stunden auf dem Gerät gesichert wird. Ergebnisse aus einer abgeschlossenen Saison werden angezeigt und lassen sich als Datei weitergeben oder verwerfen
- Voller oder gesperrter Gerätespeicher bringt Design-Umschalter, Vereinsauswahl, Einführung und Hinweise nicht mehr zum Absturz; die Versionsprüfung lädt dann nicht endlos neu. Große HEIC-Fotos werden vor dem Hochladen verkleinert
- Statistik: Einzelwertungen werden wie in der Tabelle gewertet; Ersatzschützen werden bei Verbindungsproblemen erneut geladen
- Datenbank-Regeln: Vorschlag `firestore.rules.vorschlag` mit Tests im lokalen Emulator (`tests/firestore-rules`). Nicht veröffentlicht. Vereine dürfen darin Ergebnisse für alle Mannschaften einer Liga eintragen, in der sie selbst eine Mannschaft haben, aber nicht in fremden Ligen. Dazu speichert die Ergebniseingabe jetzt die eigene Mannschaft der Liga mit (`meldendeTeamId`)
- Luftdruck: Der Tabellen-Filter fragte zusätzlich eine nicht vorhandene Sammlung `rwk_scores_<Jahr>_UNKNOWN` ab; jetzt einheitlich `_LD`
- Saisonwechsel (Auf-/Abstieg): Luftgewehr-Freihand-Mannschaften (LGS) wurden in der Kleinkaliber-Sammlung gesucht und kamen ohne Ergebnisse in die Platzierung; Ersatzschützen werden einmal und mit Wiederholung geladen statt bei einem Fehler still leer
- KM-Meldungen: Die Benachrichtigungs-Mail läuft im Hintergrund, das Ergebnis der Meldungen erscheint sofort
---
## Version 3.3.11 (23.11.2026)
- **📱 Kopfleiste bleibt sichtbar**: Auf dem Handy (Chrome und iPhone, auch als Homescreen-App) konnte die Leiste mit Login, Burger-Menü und Hell/Dunkel-Schalter wegrutschen, bis man das Gerät drehte. Ursache war eine Seite, die höher als der Bildschirm war und als Ganzes scrollte. Jetzt scrollt nur noch der Inhaltsbereich, die Leiste bleibt oben
- **⚡ iPhone: Tabellen laden flüssiger**: Auf Touch-Geräten wird die Glas-Unschärfe auf Karten, Buttons und Eingabefeldern abgeschaltet, sie bremste Safari bei langen Tabellen stark. Zusätzlich schaltet die Datenverbindung bei Störungen selbst auf eine robustere Übertragung um, wenn die normale auf dem iPhone hängt
- **📶 RWK-Tabellen bei schlechter Verbindung**: Bei fehlender Verbindung lieferte die Datenbank keinen Fehler, sondern ein leeres Ergebnis. Die Seite hielt das für „keine Daten“ und zeigte leere oder falsche Tabellen (etwa einen erfundenen Wettkampf oder Mannschaften ohne Ergebnisse). Jetzt wird jeder Teil direkt vom Server geholt, bei Problemen bis zu viermal mit wachsenden Pausen wiederholt (Zeitlimit 25 Sekunden je Versuch), und es gibt keine stillen Ersatzwerte mehr (Rundenzahl, Ersatzschützen, Vereinsnamen, Wettkampfliste). Ergebnisse, Ersatzschützen und Durchgänge laden gleichzeitig mit Saison, Ligen und Mannschaften
- **ℹ Ladeanzeige**: Beim Laden zeigt die Seite jeden Teil mit Status (wartet, wird geladen, neuer Versuch, geladen) und einen Fortschrittsbalken. Bei langsamer Verbindung erscheint ein Hinweis. Gelingt etwas nicht, steht dort statt einer unvollständigen Tabelle eine klare Meldung mit „Erneut versuchen“. Bereits geladene Teile bleiben dabei erhalten
- **🔑 Anmelden / Abmelden**: Die Knöpfe in der Kopfleiste haben jetzt immer ein Wort („Anmelden“ bzw. „Abmelden“) und einen Rahmen, auch auf dem Handy. Bisher war dort nur ein unbeschriftetes Symbol. Im Burger-Menü heißen die Einträge ebenfalls „Anmelden“ und „Abmelden“
- **🛡 Schützen einer Mannschaft laden**: Beim Aufklappen einer Mannschaft werden Ergebnisse und Schützen ebenfalls direkt vom Server geladen und bei Problemen wiederholt. Ein leeres Ergebnis wegen schlechter Verbindung konnte dort dazu führen, dass vorhandene Schützen als „fehlend“ galten und aus den Ergebnissen neu angelegt wurden. Das ist ausgeschlossen: Ein vorhandener Schütze wird nie überschrieben. Schlägt das Laden fehl, erscheint ein Hinweis
- **✅ Nach dem Speichern sofort weiter eintragen**: Nach dem Speichern wartete die Seite nacheinander auf E-Mail an den RWK-Leiter, Liga-Update, Handzettel-Upload, Protokoll und das Neuladen der Mannschaften, bevor die Zwischenliste geleert wurde. Hing davon auf dem iPhone eine Anfrage, blieb die Seite stehen und konnte erst nach einem App-Neustart weiter benutzt werden. Jetzt wird die Seite direkt nach dem erfolgreichen Speichern freigegeben (Zwischenliste leer, Erfolgsmeldung). Alles Weitere läuft im Hintergrund, E-Mails haben ein Zeitlimit. Außerdem werden gerade gespeicherte Schützen jetzt sofort als „erledigt“ gemerkt (das war bisher nicht der Fall), damit sie nicht noch einmal angeboten werden
- **📝 Ergebniseingabe bei schlechter Verbindung**: Saisons, Ligen, Mannschaften, Schützen und vorhandene Ergebnisse werden ebenfalls direkt vom Server geladen und bei Problemen bis zu viermal wiederholt. Bisher blieb die Seite bei fehlender Verbindung stillschweigend leer (keine Mannschaften, keine Schützen). Schlägt das Laden der Grunddaten fehl, erscheint jetzt eine Meldung mit „Erneut laden“. Beim Öffnen steht ein Hinweis, dass das Laden bei langsamer Verbindung dauern kann
- **✍ Ergebniseingabe**: Die Schützenliste und die automatische Auswahl des nächsten Schützen hängen nicht mehr an einer Serverantwort. Bei schlechter Verbindung blieb sonst das Feld leer und der Button „Zur Liste“ gesperrt, bis die App neu gestartet wurde
---
## Version 3.3.10 (23.11.2026)
- **🔐 KM-Meldeseite nur mit Login**: Ohne Anmeldung zeigte die Meldeseite Saison und Disziplin, aber keine Schützen. Jetzt wird man automatisch zum Login geleitet und nach erfolgreicher Anmeldung direkt zur Meldeseite zurückgebracht (Jetzt melden auf der Startseite). Das Ziel wird geprüft, es sind nur Seiten der App erlaubt
---
## Version 3.3.9 (23.11.2026)
- **🖨 Startlisten-Tool (KM-Orga)**: Die Saison-Auswahl zeigt keine archivierten Saisons mehr. Das PDF hat eine neu gestaltete Tabelle (farbiger Kopf, Zebra-Zeilen, farbige LM-Spalte, farbiges Band je Start mit Datum, Ort und Schießzeit, Seitenkopf mit Logo auch auf Folgeseiten, kompaktere Zeilen). Die Titelseite bleibt unverändert. In der Bearbeitungsansicht sitzen Stand, Uhrzeit, Durchgang, Bemerkung, LM-Häkchen und Entfernen-Button jetzt sauber in der Karte (vorher rutschte das LM-Häkchen aus der Karte), mit Spaltenüberschriften und einem eigenen Layout für Handy und Tablet
- **🔒 KM-Mannschaften fest sichern**: Jede Mannschaft hat jetzt den Button „Fest“. Eine feste Mannschaft wird beim Generieren („KI generieren“) weder gelöscht noch neu zusammengestellt, und ihre Schützen werden nicht in andere Mannschaften verteilt. Mit „Lösen“ wird die Sicherung aufgehoben. Das Löschen und Bearbeiten per Hand bleibt möglich, beim Löschen einer festen Mannschaft wird extra nachgefragt
- **🎯 Mannschaften bei Auflage**: Schüler und Jugend in Auflage-Disziplinen (z. B. Luftgewehr Auflage) bekamen beim Generieren keine Mannschaft, weil sie nur in der Einzelwertung berücksichtigt wurden. Das gilt nicht mehr
- **📋 Mannschaftsbildung folgt den Mannschaftsregeln**: Die automatische Mannschaftsbildung richtet sich jetzt nach den Regeln der Seite KM-Orga > Mannschaftsregeln (z. B. Schüler männlich und weiblich zusammen, bei Luftgewehr Freihand Herren I und Damen I getrennt, bei Auflage Senioren I-II bzw. III-V zusammen, keine Mannschaften bei Blasrohr). Bisher wurde eine ältere, nicht passende Liste aus der Datenbank benutzt. Disziplinen ohne hinterlegte Regel bilden Mannschaften nur aus Schützen derselben Klasse
---
## Version 3.3.8 (23.11.2026)
- **⏰ KM-Meldeschluss gilt bis 23:59 Uhr**: Am letzten Meldetag war das Melden bisher schon ab 00:01 Uhr gesperrt, obwohl die Saison in der Auswahl noch angeboten wurde. Jetzt gilt der Meldeschluss einheitlich bis 23:59 Uhr deutscher Zeit, auf allen KM-Seiten gleich
- **🏠 Mehrere Vereine**: Wer mehreren Vereinen angehört, wurde nach dem Neuladen der Seite teilweise in eine Schleife zwischen Vereinsauswahl und Übersicht geschickt. Die Auswahl wartet jetzt, bis die Vereine geladen sind
- **➕ KM-Mannschaften**: Der Button „Leere Mannschaft" funktionierte nicht (fehlende Anmeldung) und legte die Mannschaft bei mehreren Vereinen im falschen Verein an. Beides behoben
- **📅 Termine**: Beim Neuladen von „Termin hinzufügen" und der Terminverwaltung wurde man fälschlich weggeschickt, obwohl man angemeldet war. Außerdem blieb der Speichern-Button hängen, wenn kein Ort angegeben war
- **ℹ️ Hinweise**: In der laufenden Saison und bei der Ergebnis-Eingabe steht jetzt, wohin man sich für Ersetzungen und Korrekturen wenden kann (RWK-Leiter)
- **🔒 KM-Meldungen serverseitig abgesichert**: Melden, Ändern und Löschen prüfen jetzt auch auf dem Server, ob der Schütze zum eigenen Verein gehört, die Saison aktiv und der Meldeschluss offen ist und die Disziplin zur Saison passt. Bisher galt das nur in der Oberfläche. Für Admin und KM-Orga ändert sich nichts. Neue Saisons (z. B. 2028) funktionieren dabei ohne Anpassung
- **👥 Rollen bei KM-Meldungen**: Gemeldet, geändert oder gelöscht werden darf nur noch von Sportleitern (für den eigenen Verein), KM-Orga und Admin. Mannschaftsführer können keine KM-Meldungen mehr verändern, auch nicht über Umwege. Die Verwaltungsfunktionen der KM (Disziplinen, Altersklassen, Jahre, Ergebnisse, Startlisten) sind nur für KM-Orga und Admin schreibbar. Die Funktion Mannschaften generieren legt für Sportleiter nur Mannschaften des eigenen Vereins an
- **📱 Mobile Ansicht**: Auswahllisten und Kalender erscheinen wieder direkt am Feld statt oben rechts am Bildschirmrand. Das Burger-Menü und Dialoge (z. B. Mannschaft bearbeiten) liegen jetzt zuverlässig über der Seite. Buttons sind nicht mehr überall aufgebläht, lange Beschriftungen und Kopfzeilen brechen sauber um (KM-Anleitung, Einzelrangliste, Mitglieder-Import, App-Download, Termin speichern), und die Seiten haben mobil weniger Rand

---
## Version 3.3.7 (22.11.2026)
- **🎯 KM-Meldung: Disziplinen passen jetzt zur gewählten Saison**: Bei „Kleinkaliber Pistole" gab es gar keine Disziplinen zur Auswahl, bei „Luftdruck" erschienen dagegen alle, auch Kleinkaliber-Gewehr und 25-m-Pistole, und Blasrohr fehlte komplett. Die Zuordnung folgt jetzt den drei Schießständen: Luftdruck (Luftgewehr, Luftpistole, Zimmerstutzen, Armbrust, Licht und Blasrohr), Kleinkaliber Gewehr (50 m und 100 m) und Kleinkaliber Pistole (25 m und 50 m)

---

## Version 3.3.6 (22.11.2026)
- **🏆 KM-Meldungen für Sportleiter wieder möglich**: Auf der Meldeseite der Kreismeisterschaften erschien für Sportleiter keine Saison-Auswahl, stattdessen kam ein Fehler beim Laden der Daten. Ursache war der Zugriff auf die Altersklassen, für den die Datenbank im Browser keine Freigabe hatte. Die Altersklassen werden jetzt über den Server geladen. Fällt dieser Teil einmal aus, bleibt die Seite trotzdem benutzbar
- **🛠️ Zwei weitere KM-Seiten wieder ladefähig**: Die KM-Mannschaftsregeln und das KM-Orga-Wettkampf-Dashboard liefen auf denselben Datenbank-Zugriff ohne Freigabe und meldeten beim Öffnen einen Fehler. Beide laden ihre Daten jetzt über den Server. Das Wettkampf-Dashboard zählt ein Ergebnis als erfasst, sobald an der Meldung ein KM-Ergebnis gespeichert ist, und nutzt das Jahr der aktiven Saison statt eines fest eingestellten Jahres

---

## Version 3.3.5 (17.11.2026)
- **🔁 Ersatzschützen übernehmen die bisherigen Ergebnisse (RWK-Ordnung §12)**: Wird ein Schütze ab einem Durchgang ersetzt, übernimmt der Ersatzschütze dessen bisherige Ergebnisse. Sie stehen in seiner Zeile in den RWK-Tabellen und zählen auch in der Einzelrangliste (Gesamt und Schnitt), sodass er dort nicht nur wegen seines späteren Einstiegs hinten liegt. Vorher stand für die früheren Durchgänge nur ein Strich, es sah aus, als würde ein Durchgang fehlen. Die Mannschaftssumme war und bleibt korrekt
- **📲 Hinweis „Neue Version verfügbar" kommt nicht mehr ständig wieder**: Ein alter Zwischenspeicher im Browser bzw. in der App (vor allem am Handy) lieferte nach Updates immer wieder die alte Seite aus, sodass der Hinweis erneut erschien und das Aktualisieren nichts half. Dieser alte Zwischenspeicher wird jetzt einmalig automatisch entfernt. Gespeicherte Daten und Anmeldung bleiben erhalten

---

## Version 3.3.4 (11.11.2026)
- **🛠️ Ergebniseingabe lädt zuverlässiger**: Bei langsamer Internetverbindung oder wenn die Seite lange offen war, konnten Mannschaften oder Schützen in der Auswahl fehlen, bis man sich neu angemeldet hat. Die Listen werden jetzt auch dann vollständig angezeigt, ein Fehler bei einer einzelnen Mannschaft leert nicht mehr die ganze Liste, und nachträglich zugeordnete Schützen werden automatisch nachgeladen

---

## Version 3.3.3 (28.10.2026)
- **🐛 Einzelschützen „Alle Luftdruck Auflage" wieder sichtbar**: In den RWK-Tabellen zeigte der Einzelschützen-Tab bei der Auswahl „Alle Luftdruck Auflage" fälschlich „keine Einzelschützen gefunden". Grund: Die Gesamtliste war fest an die Ligen einer alten Saison gebunden und blieb in neuen Jahren leer. Sie wird jetzt für das jeweils gewählte Jahr automatisch aus den Luftgewehr-Auflage-Ligen zusammengestellt

---

## Version 3.3.2 (06.10.2026)
- **🎯 Liga-Einstellungen jetzt wirklich einstellbar**: Schusszahl und maximale Ringzahl lassen sich pro Liga über „Admin → Liga-Einstellungen" festlegen und speichern – ohne Code-Änderung. Beispiel: KK Auflage auf 20 Schuss umstellen
- **➕ Neue Disziplinen wählbar**: „Luftpistole Auflage" und „Blasrohr" stehen jetzt zur Auswahl; weitere Disziplinen lassen sich über „Benutzerdefiniert" ergänzen
- **🐛 Fix: Ergebnis-Eingabe bei Luftgewehr Freihand**: In Luftgewehr-Freihand-Ligen konnten Ergebnisse über 300 Ringe nicht gespeichert werden. Die Ringgrenze richtet sich jetzt nach der Liga-Einstellung (bzw. dem korrekten Disziplin-Standard), sodass bis zu 400 Ringe sauber erfasst werden
- **🔧 Liga-Einstellungen-Seite repariert**: Ligen ohne Sortier-Reihenfolge wurden nicht mehr angezeigt und Einstellungen für neue Ligen nicht gespeichert – beides behoben; die Seite zeigt für jede Liga einen passenden Vorschlag an
- **🔥 Startseite: heutige Termine wieder lesbar**: Ein Termin, der heute stattfindet, wird auf der Startseite jetzt wieder mit einer Flamme und dezentem Rand markiert statt mit grüner Fläche samt grüner Schrift – das war im Dark Mode (vor allem mobil) kaum lesbar
- **📅 Termin direkt am Kalendertag anlegen**: Angemeldete Nutzer finden im Terminkalender beim Antippen eines Tages einen Button „Termin an diesem Tag anlegen" – das Datum ist im Formular dann bereits vorausgewählt. Zusätzlich gibt es auf der Startseite in der Termin-Übersicht einen Schnellzugriff „Termin anlegen" (nur für angemeldete Nutzer)

---

## Version 3.3.1 (04.10.2026)
- **🔧 Admin: Nutzer-Troubleshooting**: Neues Werkzeug in der Benutzerverwaltung, mit dem der Administrator typische Zugangsprobleme (E-Mail-Bestätigung, Passwort zurücksetzen, Konto sperren/entsperren) direkt lösen kann – schnellere Hilfe bei Login-Problemen
- **🔗 Vereinszugang-Beantragung nachgebessert**: Der Weg zum Antrag ist jetzt an mehreren Stellen klar erreichbar (Login-Seite, Dashboard, Schießnachweis-Startseite) und führt nicht mehr versehentlich zurück zur Anmeldung
- **🔒 Kleinere interne Sicherheits- und Qualitätsverbesserungen**

---

## Version 3.3.0 (03.10.2026)
- **🏆 Vereinszugang direkt in der App beantragen**: Neue Nutzer registrieren sich und beantragen ihre Vereinsrolle (Sportleiter oder Mannschaftsführer) jetzt über ein Formular in der App – statt per formloser E-Mail. Der RWK-Leiter sieht alle Anträge in einer Übersicht und schaltet die Rechte mit einem Klick frei
- **👥 Mannschaftsführer-Seite verbessert**: Kontaktdaten (E-Mail/Telefon) sind jetzt anklickbar, auf dem Handy gibt es eine übersichtliche Karten-Ansicht statt gequetschter Tabelle. Nutzer mit mehreren Vereinen sehen die richtigen Daten je nach gewähltem Verein
- **🔄 Vereinswechsel überall möglich**: Wer mehreren Vereinen zugeordnet ist, kann den Verein jetzt auf allen Vereinsseiten umschalten (vorher nur im Dashboard)
- **🐛 Wichtiger Fix bei den Mannschaften**: Mannschaften in Luftgewehr/Luftpistole/KK-Pistole wurden beim Lösch-/Bearbeitungsschutz nicht korrekt als „hat bereits Ergebnisse" erkannt. Das ist behoben – Mannschaften mit Ergebnissen sind jetzt in allen Disziplinen zuverlässig geschützt
- **✨ Einheitlichere Bedienung**: Durchgängige „Du"-Ansprache im Vereinsbereich, aufgeräumte Hilfe-Seite und aktualisierte Einführungstexte

---

## Version 3.2.1 (02.10.2026)
- **🎯 Einzelschützen in der Mannschaftstabelle korrigiert**: Bei Einzelmeldungen (ein oder zwei Schützen eines Vereins) wurde ein geschossener Durchgang in der Übersichtszeile fälschlich als Strich angezeigt, obwohl ein Ergebnis vorlag. Jetzt werden die Durchgänge einer Einzelwertung korrekt angezeigt und summiert
- **🔄 Auf-/Abstiegs-Vorschläge zuverlässiger**: Die automatischen Auf-/Abstiegs-Vorschläge folgen jetzt sauber der RWK-Ordnung (inkl. „Zweiter steigt auf → Vorletzter der höheren Liga steigt ab"). Das Auffüllen von Ligen nach Abmeldungen bleibt wie gewohnt über den Einteilungs-Editor steuerbar
- **🧹 Kleinere Bereinigungen**: Ein wirkungsloser Liga-Filter im E-Mail-Bereich wurde entfernt, damit die Auswahl nicht mehr irreführt. Dazu interne Qualitätsverbesserungen und zusätzliche automatische Tests für die wichtigsten Berechnungen

---

## Version 3.2.0 (01.10.2026)
- **📅 Terminkalender rundum erneuert**: Größerer, übersichtlicher Monatskalender, der heutige Tag ist deutlich (gelb) markiert. Termine lassen sich mit einem Klick in den eigenen Kalender übernehmen – **Google Kalender** oder **Apple/iOS (.ics)**. Die „Nächsten Termine" zeigen „Heute / Morgen / In X Tagen" und klappen für die Details direkt auf
- **📄 Export funktioniert jetzt auch in der App**: PDF- und Excel-/CSV-Exporte (Ligalisten-Gesamtlisten, Meldebögen, Schießnachweis für Behörden) lassen sich jetzt auch in der Android-App nutzen – über das Teilen-Menü. Zuvor waren diese Funktionen auf dem Handy gesperrt
- **🔫 Schießnachweis für Behörden mobil nutzbar**: Der PDF-Nachweis und der CSV-Export sind nicht mehr auf den Desktop beschränkt. Zusätzlich werden Einträge jetzt absolut zuverlässig gespeichert, auch wenn mehrere Geräte gleichzeitig genutzt werden
- **🗄️ Schießnachweis zukunftssicher gespeichert**: Die interne Speicherung der Einträge wurde umgestellt (jeder Eintrag als eigener Datensatz), damit auch sehr viele Trainings/Wettkämpfe über Jahre problemlos gespeichert werden können. Die Umstellung bestehender Daten läuft automatisch und unbemerkt beim nächsten Öffnen – nichts geht verloren, es ist kein Zutun nötig
- **🗂️ Ligalisten & Handtabellen leichter erreichbar**: Eigener, klar sichtbarer Zugang (statt versteckt). Der Jahresfilter zeigt jetzt die tatsächlich angelegten Saisons (z. B. die laufende Saison) statt fester Jahre
- **📝 Meldebögen & Gesamtlisten verbessert**: Meldebögen lassen sich als echtes PDF speichern/teilen (nicht nur drucken), vorhandene Ergebnisse werden in der Gesamtliste vorbefüllt, und die Vorschauen sind auf dem Handy besser lesbar
- **🏠 Startseite aufgeräumt**: Der heutige Termin wird jetzt im hellen wie im dunklen Design sauber hervorgehoben, Termin-Kennzeichnungen sind einheitlich farbig, und die Seite wirkt insgesamt ruhiger
- **💬 Support & Feedback zusammengeführt**: Feedback geben, Support-Anfragen und die öffentlichen Bewertungen sind jetzt an einer Stelle gebündelt
- **📱 App-Seite korrigiert**: Die App wird als Download (APK über GitHub) bereitgestellt – die Seite erklärt jetzt den richtigen Weg zur Installation statt eines nicht verfügbaren Play-Store-Zugangs
- **📖 Handbuch aktualisiert**: Versionsangabe immer aktuell, Android-App-Beschreibung korrigiert, Termin- und Dokumente-Kapitel an den neuen Stand angepasst
- **🐛 Diverse Fixes**: Kalender-Export von Abendterminen korrigiert, einheitliche Darstellung im Dark Mode, aufgeräumter Code an mehreren Stellen

---

## Version 3.1.2 (29.09.2026)
- **📅 Terminkalender überarbeitet**: Die Termine-Seite wurde optisch und in der Bedienung erneuert – ein größerer, gleichmäßig über die Breite verteilter Monatskalender mit runden Tages-Feldern, farbige Termin-Chips je Art (Durchgang, Kreismeisterschaft, Sitzung, Kreisverband) und übersichtlichere Termin-Karten mit farbigem Akzent, Uhrzeit und Anfahrt-Link
- **🗓️ Termin mit einem Klick in den eigenen Kalender**: Neuer Button „Zum Kalender" an jedem Termin – direkt in **Google Kalender** öffnen oder als **Apple/iOS-Datei (.ics)** speichern (funktioniert auch mit Outlook und Thunderbird)
- **⏰ „Nächste Termine" klarer**: Die kommenden Termine zeigen jetzt „Heute / Morgen / In X Tagen" plus Uhrzeit an und springen per Klick direkt zum Tag im Kalender
- **🐛 Kalender-Export korrigiert**: Beim Speichern eines Abendtermins (z. B. 22:30 Uhr) wurde das Ende fälschlich auf 23:59 gesetzt. Jetzt wird die Endzeit korrekt berechnet (Start + 2 Stunden, auch über Mitternacht)
- **🧹 Aufräumen im Hintergrund**: Die Termine-Seite lädt schlanker (ungenutzte Saison-/Liga-Abfragen entfernt) und nutzt sauberen React-Zustand statt eines globalen Zwischenspeichers

---

## Version 3.1.1 (29.09.2026)
- **🔫 Luftpistole/Luftdruck in der Statistik gefixt**: In der saisonübergreifenden Statistik wurden für Luftdruck-Schützen (Luftgewehr/Luftpistole) fälschlich keine Ergebnisse gefunden. Das ist behoben – die Ergebnisse erscheinen jetzt korrekt. Zusätzlich sucht die Statistik nun in allen tatsächlich angelegten Saisons statt in einem festen Zeitfenster
- **🎯 Statistik-Ablauf verbessert**: In der saisonübergreifenden Statistik erscheint die Disziplin-Auswahl erst, nachdem ein Schütze gewählt wurde – der Ablauf ist dadurch klarer (erst suchen, dann Disziplin). Die Kurztexte im Statistik-Center wurden gestrafft
- **🔄 „Aktualisieren" in der App repariert**: Beim Tippen auf „Aktualisieren" blieben Tabellen und Daten leer, bis die App komplett neu gestartet wurde. Ursache war ein zu aggressives Leeren des lokalen Speichers, das die Datenverbindung (Firestore) beschädigte. Jetzt wird nur noch sauber neu geladen – die Daten erscheinen sofort, ohne die App zu beenden
- **🎯 Luftgewehr Freihand vorbereitet**: Für die neue Freihand-Runde werden die Ergebnisse jetzt korrekt in die Luftdruck-Auswertung einsortiert (vorher wären Freihand-Ergebnisse in einem „unbekannten" Bereich gelandet und nicht in Tabellen/Statistik aufgetaucht)

---

## Version 3.1.0
- **🎨 RWK-Tabellen rundum erneuert**: Die RWK-Tabellen-Seite wurde komplett überarbeitet – modernes, aufgeräumtes Layout, auf dem Handy übersichtliche Karten statt gequetschter Tabellen, ein mitscrollender Kopf und abwechselnd eingefärbte Zeilen für bessere Lesbarkeit
- **🥇 Farbzonen für Auf- und Abstieg**: Die Tabellen zeigen jetzt auf einen Blick, wer im Aufstiegs-, Sicherheits- oder Abstiegsbereich steht (farbige Zonen, abhängig von der Ligagröße). Eine Legende erklärt die Farben
- **📈 Auf-/Abstiegs-Prognose**: Während der Saison wird abgeschätzt, wer voraussichtlich auf- oder absteigt. Nach dem letzten Durchgang steht es klar da: „Aufstieg geschafft", „Klassenerhalt geschafft" oder „Abstieg"
- **📊 Direkt zur Statistik**: Aus den RWK-Tabellen führt jetzt ein Weg direkt zur passenden Statistik – vom Schützen zur saisonübergreifenden Vereins-Analyse und von der Mannschaft zur Mannschafts-Übersicht
- **📄 PDF-Listen modernisiert**: Die PDF-Ausgaben der RWK-Tabellen (Liga- und Mannschaftslisten) wurden schicker gestaltet – mit Vereinslogo, klarer Kopfzeile, dezenten Trennlinien und Fußzeile
- **🧹 Aufräumen im Hintergrund**: Nicht mehr genutzter Code und alte Dateien wurden entfernt; die RWK-Tabellen laden Daten effizienter (weniger Datenbank-Abfragen)

---

## Version 3.0.14
- **📅 Saison-Auswahl deutlicher**: Die Auswahl der Saison wurde in der Ergebniserfassung prominenter und leichter auffindbar gestaltet

---

## Version 3.0.13
- **✏️ Starterlisten-Bearbeitung verbessert**: Beim Speichern gibt es jetzt klares Feedback, die Reihenfolge beim Verschieben von Startern bleibt korrekt erhalten und ein Fehler bei der Altersklassen-Anzeige wurde behoben

---

## Version 3.0.12
- **📄 KM-Startlisten-PDF verschönert**: Die PDF der Startlisten wurde optisch überarbeitet (Vereinslogo, dezente Trennlinien, kompakteres Layout mit Fußzeile) und der Vereinsfilter korrigiert

---

## Version 3.0.11
- **🏢 Neu: Vereins-Übersicht**: Eine neue öffentliche Seite „Vereine" (in Menü und Seitenleiste verlinkt) listet alle Mitgliedsvereine mit Vereinsnummer, Anfahrt-Link (Google Maps), Homepage und – sofern gepflegt – den Ausrichter-Ständen (Luftdruck / KK-Gewehr / KK-Pistole). Mit Suchfeld und Kennzahlen. Reine Ansicht
- **🌐 Vereins-Homepage pflegbar**: Vereine können jetzt ihre Website hinterlegen (Sportleiter/Vorstand auf der Mitglieder-Seite, Admin in der Vereinsverwaltung). Der Link erscheint in der Vereins-Übersicht
- **🗂️ Vereinsdaten gebündelt**: Auf der Mitglieder-Seite sind Ausrichter-Stände, Anfahrt und Homepage jetzt in einer aufgeräumten „Vereinsdaten"-Karte zusammengefasst
- **🎨 Startseite aufgeräumt**: Das große „Android App"-Banner ist einem dezenten Link im Fußbereich gewichen. Der Statistik-Hinweis ist jetzt auch im Dark Mode gut lesbar

---

## Version 3.0.10
- **👥 Neu: Mannschafts-Statistik**: Unter „Statistiken → Mannschafts-Übersicht" werden alle Schützen einer Mannschaft auf einer Seite gezeigt – je Schütze mit Kennzahlen (Summe, Schnitt, Spanne, bestes/schlechtestes Ergebnis, Anzahl Durchgänge) und einem Verlaufsdiagramm über die Durchgänge. Auswahl über Saison → Liga → Mannschaft
- **🔎 Schützensuche verbessert (saisonübergreifend)**: In der saisonübergreifenden Statistik findet man einen Schützen jetzt auch, wenn nur der Vor- ODER nur der Nachname bekannt ist (vorher musste der Name von vorne passen). Zusätzlich lassen sich pro Saison die einzelnen Durchgänge aufklappen, um die Berechnung nachzuvollziehen
- **📊 Statistiken besser auffindbar**: Neuer „Statistiken"-Button in den RWK-Tabellen und ein Hinweis-Banner auf der Startseite führen direkt zum Statistik-Bereich

---

## Version 3.0.9
- **🔑 KM-Zugang für KM-Organisatoren repariert**: Reine KM-Organisatoren (deren Rolle als Einzelfeld hinterlegt ist) wurden vom System teilweise nicht als solche erkannt und sahen ihren KM-Bereich nicht. Das Erkennen der KV-Rolle berücksichtigt jetzt beide gespeicherten Formen – der KM-Bereich erscheint wieder zuverlässig. Auch neu über die Benutzerverwaltung vergebene KV-Rollen werden jetzt korrekt gespeichert
- **📍 Anfahrt zum Ausrichter (aus 3.0.8)**: Der Termin-Ort ist anklickbar und öffnet Google Maps; Anfahrt-Link je Verein pflegbar in Vereinsverwaltung und auf der Mitglieder-Seite
- **🏠 Vereine ohne eigene Stände**: Neues Kästchen „keine eigenen Stände" (z. B. Schießsportgemeinschaft) – Standkapazität und Anfahrt entfallen dann und werden nicht mehr als „offen" markiert
- **🧹 Aufräumen im Hintergrund**: Nicht mehr genutzte Reste einer früher angedachten Vereinssoftware und das alte Premium-System wurden aus Code und Sicherheitsregeln entfernt. Die Zugriffsregeln (Firestore-Rules) wurden verschlankt und robuster gemacht, ohne die Berechtigungen der aktiven Rollen (Sportleiter, Mannschaftsführer, KM-Orga, Admin) zu verändern. Der Schießnachweis ist unverändert für alle registrierten Nutzer kostenlos nutzbar

---

## Version 3.0.8.1
- **🏠 Vereine ohne eigene Stände kennzeichnen**: In der Vereinsverwaltung gibt es jetzt ein Kästchen „keine eigenen Stände" (z. B. für Schießsportgemeinschaften). Ist es gesetzt, entfallen Standkapazität und Anfahrt-Link für diesen Verein – er wird in den Übersichten nicht mehr fälschlich als „nicht gepflegt/offen" markiert, sondern zeigt „entfällt". Auf der Mitglieder-Seite erscheint entsprechend „entfällt (keine eigenen Stände)" statt einer Pflege-Aufforderung
- **✏️ Hinweis beim Termin-Anlegen gekürzt**: Der Anfahrt-Hinweis auf der Termin-Anlegen-Seite wurde gestrafft

---

## Version 3.0.8
- **📍 Anfahrt zum Ausrichter mit einem Klick**: An den Terminen ist der Ort jetzt anklickbar und öffnet die Anfahrt in Google Maps (neuer Tab) – so finden auch ortsunkundige Schützen den Weg zum ausrichtenden Verein. Der Link wird pro Verein hinterlegt: Admins pflegen ihn zentral in der Vereinsverwaltung („Anfahrt (Google-Maps-Links)"), Sportleiter/Vorstand können den Link ihres eigenen Vereins direkt auf der Mitglieder-Seite eintragen, ändern oder löschen (mit Sicherheitsabfrage). Zum Eintragen einfach in Google Maps „Teilen → Link kopieren" und einfügen
- **🔗 Lange Links in Termin-Beschreibungen aufgeräumt**: Enthält eine Termin-Beschreibung einen langen Link (z. B. eine Google-Maps-URL), wird dieser jetzt als kurzer, klickbarer Link („📍 Karte öffnen") dargestellt, statt als lange Zeichenkette aus dem Kasten zu laufen

---

## Version 3.0.7
- **🔒 KM-Bereich: Zugriff korrekt beschränkt**: Wichtiger Sicherheits-Fix — der Kreismeisterschafts-Bereich war durch einen Programmierfehler für jeden eingeloggten Nutzer zugänglich, unabhängig von der Rolle. Jetzt kommen nur noch Sportleiter, KM-Organisatoren (Kreis-Wettkampfleiter) und Administratoren hinein. Vorstände, Mannschaftsführer und einfache Vereinsvertreter haben keinen KM-Zugang mehr
- **💾 Ergebniserfassung: sicheres Speichern**: Beim gemeinsamen Speichern mehrerer Ergebnisse wird jetzt entweder alles oder nichts geschrieben. Vorher konnte bei einem Abbruch mitten im Vorgang ein Teil der Ergebnisse fehlen, während trotzdem „erfolgreich" gemeldet wurde – das ist ausgeschlossen
- **✅ Ergebniserfassung: Prüfung vor dem Speichern**: Vor dem Abspeichern werden die Ringzahlen geprüft. Unmögliche Werte (negativ oder über dem Maximum der Disziplin) blockieren das Speichern mit klarem Hinweis. Fehlen bei einem Schützen frühere Durchgänge (z. B. Durchgang 3 erfasst, aber 1 und 2 fehlen), gibt es eine Rückfrage – bei Nachschießen einfach bestätigen, bei falsch gewähltem Durchgang abbrechen und korrigieren. Gilt auch für automatisch per Handzettel ausgelesene Ergebnisse
- **📸 Handzettel: mehrere Seiten auf einmal**: Fotografiert man mehrere Handzettel-Seiten, werden jetzt alle nacheinander automatisch ausgelesen (vorher nur die erste Seite). Der Fortschritt wird pro Seite angezeigt; ein Fehler auf einer Seite stoppt die übrigen nicht
- **🎯 KM-Meldungen: Wettkampfklasse & Doppelmeldungs-Hinweis schon bei der Auswahl**: Beim Anmelden von Schützen steht jetzt direkt neben dem Namen, in welche Wettkampfklasse er fällt. Ist ein Schütze in allen gewählten Disziplinen bereits gemeldet, erscheint vorab ein Hinweis „bereits gemeldet" – so fällt die Doppelmeldung schon vor dem Absenden auf
- **🏠 Ausrichter-Vorschlag mit einem Klick**: In der Liga-Einteilung setzt der neue Button „Ausrichter-Vorschlag übernehmen" für alle Ligen auf einen Schlag die faire Rotations-Empfehlung – praktisch, um nach manuellen Änderungen wieder zum Vorschlag zurückzukehren
- **🧭 Klarere Hinweise bei leeren Listen**: An mehreren Stellen erklären Hinweistexte jetzt, was zu tun ist, statt nur leere Felder zu zeigen – z. B. „noch keine Meldungen, über ‚Meldung für Verein erstellen' anmelden" oder ein Hinweis, wenn der eigene Verein in einer Saison keine gemeldete Mannschaft hat

---

## Version 3.0.6
- **🔄 „Aktualisieren" lädt Daten jetzt sofort**: Beim Klick auf „Aktualisieren" im Update-Hinweis blieben Tabellen und Startseite leer, bis die App komplett neu gestartet wurde. Ursache war, dass direkt nach dem Abmelden des Service Workers neu geladen wurde und die Datenverbindung (Firestore) nicht sauber neu aufbaute. Jetzt wird kurz gewartet, bis die Abmeldung durch ist, und die Seite anschließend vollständig frisch geladen – die Daten erscheinen sofort, ein manueller App-Neustart ist nicht mehr nötig

---

## Version 3.0.5
- **📋 Admin-Übersicht: Ausrichter-Stände je Verein**: In der Vereinsverwaltung zeigt eine Tabelle auf einen Blick, welcher Verein welche Disziplinen ausrichten kann (Luftdruck / KK-Gewehr / KK-Pistole). Noch nicht gepflegte Vereine sind hervorgehoben, mit Zähler „x noch offen".
- **🏠 Standkapazität auch für Sportleiter pflegbar**: Sportleiter können die Ausrichter-Stände ihres eigenen Vereins jetzt direkt auf der Mitglieder-Seite setzen (kleines Feld über der Liste). Eine dezente Erinnerung auf dem Dashboard weist darauf hin, solange der eigene Verein noch nicht gepflegt ist – und verschwindet, sobald mindestens eine Disziplin gewählt wurde.
- **🏠 Ausrichter-Rotation für den 1. Durchgang**: Neu in der Liga-Einteilung – pro Liga wird vorgeschlagen, welcher Verein den 1. Durchgang ausrichtet. Der Vorschlag rotiert fair über die Jahre: Wer zuletzt (oder noch nie) ausgerichtet hat, steht oben; wer letztes Jahr dran war, rückt nach hinten. So trifft es nicht jedes Jahr dieselben Vereine. Die Auswahl ist pro Liga über ein Dropdown änderbar; mit „Ausrichter speichern" wird die diesjährige Einteilung für die Rotation festgehalten (getrennt je Liga, Luftdruck und Kleinkaliber unabhängig)
- **🎯 Vereins-Standkapazität (wer kann was ausrichten)**: In der Vereinsverwaltung lässt sich jetzt pro Verein hinterlegen, welche Wettkämpfe er an eigenen Ständen ausrichten kann (Luftdruck / KK-Gewehr / KK-Pistole). Vereine ohne passenden Stand werden beim Ausrichter-Vorschlag nicht vorgeschlagen – wichtig z. B. für KK-Pistole (25m-Stand). Fehlt die Angabe noch, erinnert ein Hinweis nach dem Login (für Admin/KV-Orga) ans Nachpflegen
- **🐛 E-Mail-Verteiler: Empfänger gingen verloren**: Wichtiger Fix — beim Versand an mehrere Gruppen (z. B. „Meine Liste" + „Sportleiter" + „Mannschaftsführer") kamen viel zu wenige Empfänger an, weil Kontakte, die mehreren Gruppen angehören (z. B. ein Sportleiter, der auch in „Meiner Liste" steht), nur der ersten Rolle zugeordnet und aus den anderen Gruppen herausgefiltert wurden. Jetzt zählt ein Kontakt in ALLE Gruppen, denen er angehört – der Verteiler erreicht wieder alle ausgewählten Personen. Zusätzlich: Doppel-Adressen werden unabhängig von Groß-/Kleinschreibung erkannt und der Versand hält zwischen den Sende-Blöcken eine kurze Pause ein (schützt vor dem Rate-Limit bei großen Verteilern)
- **🐛 Gesamtliste-Excel: Rang-Berechnung korrigiert**: In der Excel-Gesamtliste stand beim Rang „#NAME?" (die verwendete RANG-Funktion vertrug die verstreuten Zellbezüge nicht). Der Rang wird jetzt über eine sprach- und versionsunabhängige Vergleichsformel berechnet – Einzel- und Mannschaftsrang rechnen sich damit korrekt und aktualisieren sich weiterhin automatisch beim Eintragen der Ringe
- **📊 Gesamtliste-Generator: alle Saisons wählbar**: Im Gesamtergebnisliste-Generator ließ sich keine Saison auswählen, wenn gerade keine Saison auf „Laufend" stand. Jetzt werden alle Saisons angeboten (auch in Vorbereitung oder abgeschlossen), nach Jahr sortiert; die Liga-Auswahl richtet sich automatisch nach der gewählten Saison (und damit nach Disziplin Luftdruck/Kleinkaliber)

---

## Version 3.0.4
- **📋 Liga-Einteilung als Text kopieren**: Neuer Button „Als Text kopieren" in der Liga-Einteilung. Er erzeugt eine übersichtliche Auflistung (Liga → Mannschaft → Schützen, Einzelmeldungen gekennzeichnet) und legt sie in die Zwischenablage – ideal zum Verschicken an die Sportleiter zur Kontrolle. Ist die Zwischenablage nicht verfügbar, wird stattdessen eine Textdatei heruntergeladen
- **🔢 Liga-Einteilung: Meldungsübersicht & keine starre 6er-Warnung**: Oben in der Liga-Einteilung steht jetzt eine Gesamtaufzählung der Meldungen je Disziplin (z. B. „LGA: 21 Mannschaften + 3 Einzel, LGS: 4 … , LP: 3 …"). Die Ligen zeigen nur noch die tatsächliche Anzahl – das starre „x / 6" samt Warnzeichen wurde entfernt, da auch ausgeglichene Aufteilungen wie 6/5/5/5 völlig in Ordnung sind
- **👥 Liga-Einteilung: Schützennamen sichtbar & Zugang ohne Analyse**: In der Liga-Einteilung stehen jetzt unter jeder Mannschaft die Schützennamen – so sieht man auf einen Blick, welcher Einzelstarter (z. B. per Nachname) zu welcher Mannschaft passt. Außerdem kommt man über „Aktuelle Einteilung anzeigen" auch ohne vorherige Analyse direkt zur Einteilung (nur Ziel-Saison wählen) und kann dort per Drag & Drop sortieren; die Analyse wird nur noch für den automatischen Auf-/Abstieg und den Ligagrößen-Ausgleich nach Ringzahl benötigt
- **🏅 RWK-Tabellen: Einzelmeldungen außer Wertung**: Einzelmeldungen (Mannschaften mit weniger als 3 Schützen) erscheinen in der Mannschaftstabelle jetzt als „Einzel" gekennzeichnet, bekommen aber keinen Platz und werden nicht in die Mannschaftsplatzierung eingerechnet (analog zu „außer Konkurrenz"). Sie verfälschen dadurch auch nicht mehr die Wertung der echten Mannschaften. In der Einzelrangliste tauchen die Schützen wie gewohnt auf
- **🔒 Liga-Einteilung: Disziplin bleibt immer erhalten**: Beim manuellen Verschieben (Drag & Drop / Dropdown) und beim automatischen Ausgleich wird die Disziplin einer Mannschaft (LGA / LGS / LP) jetzt nie mehr verändert. Der Versuch, eine Auflage-Mannschaft in eine Pistolen-Liga (oder umgekehrt) zu ziehen, wird mit einem Hinweis abgelehnt, statt die Disziplin umzuschreiben. So kann nicht mehr versehentlich aus einer LGA- eine LP-Mannschaft werden
- **📊 Mannschaftsverwaltung: Disziplin-Übersicht**: In der Admin-Mannschaftsverwaltung wird jetzt gezählt, wie viele Mannschaften (und Einzel) je Disziplin gemeldet sind (LGA / LGS / LP bzw. KKG / KKP) – praktisch zum Prüfen der Meldungen
- **🛡️ Auf-/Abstieg: keine Disziplin-Verwechslung mehr**: Wichtiger Fix — der Auf-/Abstieg konnte bei gleichnamigen Mannschaften (z. B. „SGi Einbeck I" gibt es in Auflage UND Luftpistole) versehentlich die falsche Mannschaft erwischen und dabei ihre Disziplin umstellen (aus einer Luftpistolen- wurde eine Auflage-Mannschaft). Der unsichere reine Namensabgleich wurde entfernt; Mannschaften werden jetzt ausschließlich innerhalb derselben Disziplin zugeordnet und niemals über Disziplingrenzen hinweg verschoben
- **🏷️ Auf-/Abstieg: Disziplin-Kennzeichen in der Einteilung**: In der Liga-Einteilung steht jetzt hinter jeder Mannschaft die Disziplin (LGA / LGS / LP) als Kennzeichen – hilfreich beim Sortieren und Einordnen, besonders bei den „Nicht zugewiesen"-Mannschaften
- **⚖️ Auf-/Abstieg: Ligagrößen automatisch ausgleichen**: Neuer Button „Ligagrößen ausgleichen" in der Einteilungs-Übersicht. Er bringt die Auflage-Ligen auf die gewünschten Größen – Kreisoberliga und Kreisliga werden mit je 6 Mannschaften gefüllt, die restlichen Mannschaften möglichst gleichmäßig auf die Kreisklassen verteilt (statt z. B. 6/6/2 lieber 6/6/4/4). Aufgefüllt wird nach Vorjahres-Ringzahl (stärkste rücken auf, schwächste ab), neue Mannschaften ohne Vorjahr starten unten, und die Reihenfolge I/II/III eines Vereins bleibt gewahrt (I nie tiefer als II, dürfen aber zusammen in einer Liga sein). Einzelstarter werden dabei per KI passend einsortiert – zur Mannschaft ihres Vereins bzw. bei gleichem Nachnamen zu deren Liga (mit deterministischem Fallback, falls die KI nicht erreichbar ist). Jede Liga zeigt jetzt „x / 6" an, und alles bleibt per Drag & Drop anpassbar
- **🐛 Auf-/Abstieg: „e.V." im Mannschaftsnamen**: Mannschaften wurden nicht erkannt, wenn der Name in einer Saison mit „e.V." und in der anderen ohne geführt wurde (z. B. „SC Naensen I" ↔ „SC Naensen e.V. I") – sie landeten fälschlich als „neue Mannschaft" unter „Nicht zugewiesen". Der Abgleich ignoriert „e.V." jetzt vollständig, sodass solche Mannschaften korrekt zugeordnet werden
- **🎯 Auf-/Abstieg: richtige Disziplin bei gleichnamigen Mannschaften**: Vereine mit gleichnamigen Mannschaften in mehreren Disziplinen (z. B. „Naensen I" in Auflage UND Freihand, „SGi Einbeck I" in Auflage UND Luftpistole) wurden beim Auf-/Abstieg teils dem falschen Team zugeordnet – dadurch blieb z. B. die Auflage-Mannschaft „Nicht zugewiesen". Der Abgleich unterscheidet jetzt sauber nach Disziplin (Auflage / Freihand / Pistole getrennt), sodass jede Mannschaft in ihrer richtigen Liga landet. Auch die Stärke-Sortierung (I/II/III) läuft jetzt je Disziplin getrennt
- **🔢 Auf-/Abstieg: Mannschaftsstärke I/II/III wird durchgesetzt**: Nach dem Auf-/Abstieg wird pro Verein automatisch geprüft, dass die erste Mannschaft (I) nie tiefer steht als die zweite (II), die II nie tiefer als die III usw. Wenn z. B. die „II" eines Vereins höher landet als die „I", tauschen sie die Liga-Plätze, sodass die I in der höheren der beiden Ligen steht – unabhängig vom Vorjahresergebnis. Gilt getrennt je Disziplin (Auflage / Freihand / Pistole)
- **🗂️ Auf-/Abstieg: Liga-Einteilung per Drag & Drop**: Nach „Bestätigte anwenden" (oder per Button „Aktuelle Einteilung anzeigen") erscheint eine nach Liga gruppierte Übersicht aller gemeldeten Mannschaften der Ziel-Saison. Mannschaften lassen sich jetzt einfach per Drag & Drop zwischen den Ligen verschieben (am Handy alternativ per Dropdown) – wie beim Umsortieren der KM-Startlisten; jede Änderung wird sofort gespeichert. Neu gemeldete Mannschaften ohne Vorjahr stehen unter „Nicht zugewiesen" und werden von dort in die passende Liga gezogen. Übersprungene Mannschaften des letzten Anwendens werden jetzt sichtbar in der Seite aufgelistet (mit Begründung) statt nur in der Entwickler-Konsole. Zusätzlich: Freihand/Pistole (offene Klassen) werden beim Anwenden nicht mehr als vermeintliche Fehler gemeldet, und der Liga-Namensabgleich erkennt auch ausgeschriebene Varianten („Luftgewehr Freihand" ↔ „LG Freihand")
- **🔼🔽 Auf-/Abstieg mehrfach anwendbar (idempotent) & robuster**: Der Auf-/Abstieg berechnet die neue Liga jetzt immer aus der Vorjahresliga plus Auf-/Abstieg – nicht mehr aus der aktuell gesetzten Liga. Dadurch kann man „Bestätigte anwenden" mehrfach klicken, ohne dass Mannschaften versehentlich zwei Ligen weit verschoben werden; frühere Fehlzuordnungen werden beim erneuten Anwenden automatisch korrigiert. Zusätzlich ist der Abgleich der Mannschafts- und Ligennamen zwischen den Saisons unempfindlich gegen Schreibvarianten (z. B. „2. Kreisklasse" ↔ „2.Kreisklasse", „e.V." ↔ „eV.")
- **📅 Abgabetermin auf der Startseite**: Läuft eine Saison und ist das „Wettkampfende" gepflegt, erscheint oben auf der Startseite ein blauer Hinweis „Abgabe der Ergebnisse bis …" — im selben Stil wie der Meldeschluss-Hinweis. Nach dem Termin steht noch eine Woche „Abgabetermin war am …", danach blendet er sich aus. Der Bereich (RWK/KM) steht nicht mehr doppelt davor, da er bereits im Saisonnamen enthalten ist
- **📊 Gesamtliste als Excel & PDF (mit Rechenformeln)**: Im Gesamtergebnisliste-Generator gibt es jetzt zwei neue Buttons: „Excel (mit Formeln)" und „PDF". Die Excel-Datei bringt echte Formeln mit — die Gesamt-Spalten rechnen sich pro Durchgang automatisch hoch, die „Mannschaft Total"-Zeile summiert die drei Schützen, und Einzel- wie Mannschaftsrang werden per Formel (RANG) automatisch berechnet. Trägt man Ringe ein, aktualisiert sich alles von selbst. Vorbefüllt werden Vereine, Mannschaften, Schützen und – falls die Saison schon läuft – bereits erfasste Ergebnisse; oben ist pro Durchgang Platz für Ort, Datum und Uhrzeit. Die PDF ist dieselbe Vorlage zum Ausdrucken und handschriftlichen Ausfüllen (leere Felder, nur Vereine und Schützen vorausgefüllt). Beides im Querformat A4
---

## Version 3.0.3
- **📄 Ligalisten & Meldebögen verbessert**: Auf den Durchgangs-Meldebögen und Gesamtergebnislisten stehen Mannschaftsführer jetzt mit Name, Telefon UND E-Mail — aber nur für eingeloggte Nutzer (öffentlich bleiben die Kontaktdaten verborgen) und nur, wenn sie eingetragen wurden. Ältere Einträge (Alt-Feld „Mannschaftsführer") werden dabei berücksichtigt. Der Meldebogen zeigt jetzt alle gemeldeten Mannschaften (vorher auf 10 begrenzt). Der „Abgabetermin" auf der Gesamtliste stammt aus dem neuen, pflegbaren Saison-Feld „Wettkampfende" (Fallback: Luftdruck 1. März, Kleinkaliber 15. August). Meldebogen bleibt A4 hochkant, Gesamtliste A4 quer
- **🧭 Mannschaft anlegen führt Schritt für Schritt**: Im Vereinsbereich wählt man jetzt zuerst die Disziplin, dann wird die Mannschaftsstärke automatisch vorgeschlagen — und zwar korrekt PRO Disziplin gezählt (erste Freihand-Mannschaft = I, erste Auflage-Mannschaft ebenfalls = I). So wird nicht mehr versehentlich über verschiedene Disziplinen hinweg durchnummeriert. Der Mannschaftsname bleibt schlicht (z. B. „Einbecker SGi I"), ohne Disziplin-Zusatz. Mit erklärendem Hinweis für neue Nutzer
- **📋 „Meldungen abgeschlossen"-Kennzeichen**: Nach dem automatischen Schließen des Meldefensters wird die Saison in der Saisonverwaltung mit einem Hinweis „Meldungen abgeschlossen" markiert (der Status bleibt „Vorbereitung"). Beim erneuten Öffnen oder beim Setzen auf „Laufend" verschwindet der Hinweis wieder
- **📇 Schützen in der Mannschafts-Mail**: Die E-Mail beim Anlegen einer Mannschaft listet jetzt die gemeldeten Schützen namentlich auf (zur Kontrolle) — für den RWK-Leiter und den anlegenden Nutzer
- **📋 Bessere Zusammenfassung nach Meldeschluss**: Die automatische „Meldefenster geschlossen"-E-Mail an den RWK-Leiter listet die gemeldeten Mannschaften jetzt nach Verein auf (plus Einzelmeldungen) und enthält direkte Links zu den nächsten Schritten (Auf-/Abstieg, Mannschaften, Saisonstatus)
- **📱 Mobile: Dialoge & Flackern behoben**: Dialoge (z. B. „Neue Mannschaft") öffnen sich auf dem Handy jetzt sofort korrekt als Vollbild-Fenster, statt kurz die Desktop-Ansicht zu zeigen und „nach oben zu springen". Ursache war die Geräteerkennung, die erst nach dem ersten Anzeigen umschaltete — das ist behoben (wirkt sich auch auf mobile Tabellen-Darstellungen aus). Zusätzlich wird der Hintergrund gesperrt, solange ein mobiler Dialog offen ist. Breite Tabellen (z. B. Benutzerverwaltung) sind mobil jetzt horizontal scrollbar statt abgeschnitten
- **📧 E-Mail-System gezielter**: Der Kontakte-Tab hat jetzt Suche und einen Rollenfilter (Sportleiter / Mannschaftsführer / KV-Orga / App-Benutzer / nur E-Mail-Liste). Beim Verfassen lassen sich Gruppen frei kombinieren und zusätzlich einzelne Kontakte über Suche/Filter gezielt dazunehmen (inkl. „Alle sichtbaren hinzufügen" — praktisch für die Kontakte der Kreissportleiterin). App-Benutzer werden im Kontakte-Tab mit Verweis auf die Benutzerverwaltung angezeigt (löschen/verwalten dort)
- **🎯 Einzelstarter wieder meldbar (Vereinsbereich)**: Beim Anlegen einer Mannschaft unter „Meine Mannschaften" kann bei der Mannschaftsstärke jetzt wieder „Einzel" gewählt werden — vorher war diese Option nur im Admin-Bereich verfügbar
- **🏷️ Einzelmeldungen klar gekennzeichnet**: In der Mannschaftsliste (Verein und Admin) wird eine Einzelmeldung jetzt mit einem eigenen „Einzel"-Badge angezeigt — man muss nicht mehr auf die Schützenzahl schauen
- **🧹 Doppelter Button entfernt**: Der „Neue Mannschaft"-Button erschien auf der Vereinsseite doppelt; jetzt nur noch einmal
- **📱 Mobile-Ansicht verbessert**: Der Mannschaftsname steht in der mobilen Kartenansicht jetzt als klare Überschrift (vorher gequetscht in einer „Name:"-Zeile)
- **🗑️ Benutzer vollständig löschbar**: Beim Löschen eines Benutzers in der Verwaltung werden jetzt App-Berechtigungen, etwaige KM-Berechtigungen, der Verteiler-Eintrag (E-Mail-Liste) UND der Login-Zugang (Firebase Authentication) entfernt. Vorher blieb der Login-Zugang bestehen, sodass gelöschte Nutzer wieder auftauchen konnten
- **📧 E-Mail-Verteiler aufgeräumt**: Die Verteilergruppen entsprechen jetzt den tatsächlich genutzten Rollen — Sportleiter, Mannschaftsführer, KV-Orga, „Meine Liste" (manuell gepflegte Kontakte) und „Alle App-Benutzer". Nicht mehr genutzte Gruppen aus Vereinssoftware-Zeiten (Vorstand, Kassenwart, Schriftführer) wurden entfernt. Reine Schießnachweis-Nutzer ohne RWK-Rolle zählen nur zu „Alle App-Benutzer", nicht zu den Rollen-Gruppen
- **📇 Kontakte klarer & korrekter**: Im Kontakte-Tab ist jetzt erkennbar, ob ein Kontakt ein App-Konto mit Rolle (Sportleiter/Mannschaftsführer/KV-Orga) ist oder ein reiner E-Mail-Kontakt ohne App-Konto. Die Sportleiter-Erkennung berücksichtigt jetzt auch ältere Datensätze (Legacy-Rolle „Vereinsvertreter"), sodass die Sportleiter-Gruppe vollständig ist. Manuelle Listen-Kontakte lassen sich zusätzlich einer Rollen-Gruppe zuordnen (z. B. einen externen Kontakt zur Sportleiter-Verteilung hinzufügen)
- **🐛 Meldeschluss-Datum korrigiert (Zeitzone)**: Die Meldeschluss-Erinnerung zeigte das Datum einen Tag zu spät an (z. B. 17.09. statt 16.09.) und rundete die Resttage falsch, weil der Server in UTC läuft, die Anzeige aber deutsche Zeit nutzte. Meldeschluss-Datum wird jetzt zeitzonenunabhängig als Kalendertag behandelt — Erinnerung, Startseiten-Banner und Saisonverwaltung zeigen einheitlich denselben Tag
- **🔼🔽 Auf-/Abstieg jetzt anwendbar**: Bestätigte Vorschläge sortieren die tatsächlich gemeldeten Mannschaften der neuen Saison automatisch in die richtige Liga ein (vorher nur Vorschau). Mannschaften, die noch keiner Liga zugeordnet sind, werden anhand ihrer Vorjahresliga plus Auf-/Abstieg eingeordnet – manuelles Vorsortieren der Auflage-Ligen entfällt. Es werden ausschließlich bereits gemeldete Mannschaften bearbeitet: nichts wird hinzugefügt oder überschrieben; nicht mehr gemeldete Vorjahres-Mannschaften werden übersprungen (und in der Rückmeldung ausgewiesen). Auswahl der Ziel-Saison im Auf-/Abstiegs-Bereich; die Quell-Saison bleibt unverändert. Auf-/Abstieg bleibt innerhalb derselben Disziplin. Korrektur: Luftgewehr-Auflage-Ligen (Kreisoberliga/Kreisliga/Kreisklassen) haben wieder Auf-/Abstieg; echte offene Klassen (LG Freihand, Luftpistole, KK-Sportpistole) bleiben ausgenommen
- **📣 RWK-Meldefenster öffnet automatisch**: Über das neue Feld „Meldestart" (Saisonverwaltung, sichtbar bei Status „Vorbereitung") öffnet der tägliche Cron das Meldefenster am hinterlegten Tag automatisch (Status → „Anmeldung möglich") und informiert Sportleiter, Mannschaftsführer und KM-Orga per E-Mail (inkl. Hinweis, dass Öffnung/Schließung täglich gegen 09:00 Uhr erfolgt). Empfehlung: 4 Wochen vor Wettkampfbeginn
- **🔒 RWK-Meldefenster schließt automatisch**: Ist der Meldeschluss einer RWK-Saison vorbei, setzt der tägliche Cron den Status von „Anmeldung möglich" zurück auf „Vorbereitung" (keine weiteren Meldungen möglich) und schickt dem RWK-Leiter eine Zusammenfassung mit der Anzahl gemeldeter Mannschaften
- **⏰ Automatische Meldeschluss-Erinnerung**: Rund eine Woche vor einem Meldeschluss (RWK und KM) erhalten alle Sportleiter, Mannschaftsführer und die KM-Organisation automatisch eine gestaltete Erinnerungs-E-Mail (inkl. hinterlegter Signatur). Der Versand erfolgt einmalig pro Saison über einen täglichen Cron-Job
- **📧 Bestätigungs-E-Mail beim Mannschaft-Anlegen**: Wer eine neue RWK-Mannschaft anlegt, erhält jetzt zusätzlich zum RWK-Leiter selbst eine Kopie der Benachrichtigung per E-Mail (mit „Angelegt von")
- **🔐 Automatische Abmeldung repariert (auch in der App)**: Die Abmeldung nach 10 Minuten Inaktivität funktioniert jetzt zuverlässig — auch in der Android-/iOS-App. Bisher basierte sie auf einem Timer, der im Hintergrund (App minimiert oder Bildschirm gesperrt) pausierte und beim Zurückkehren fälschlich neu startete, sodass praktisch nie abgemeldet wurde. Jetzt wird die tatsächlich vergangene Zeit seit der letzten Aktivität gemessen und beim Wiederöffnen der App geprüft
- **🧹 Aufgeräumt**: Ungenutzte Wartungs-Komponente mit veraltetem Meldeschluss-Datum entfernt; Footer-Ausrichtung am Desktop korrigiert

---

## Version 3.0.1
- **🔒 Kreismeisterschafts-Schnittstellen abgesichert**: Alle schreibenden KM-Funktionen (Meldungen anlegen/ändern/löschen/verschieben, Ergebnisse speichern und importieren, Mannschaften generieren/bearbeiten/löschen, Disziplinen, Jahre/Saisons, Altersklassen, Startlisten, David21-Import, Mannschaftsregeln) prüfen jetzt serverseitig Anmeldung und KM-Berechtigung — vorher waren einige ohne echte Prüfung erreichbar. Zusätzlich wurde ein unsicherer „Pseudo-Anmelde"-Weg beim KM-Melden durch echte Token-Prüfung ersetzt
- **🐛 Bugfix Mannschaften generieren**: Beim automatischen Erstellen von KM-Mannschaften wurden die Mannschaftsregeln am falschen Ort gesucht und daher nicht angewandt — jetzt werden die konfigurierten Regeln korrekt geladen und berücksichtigt
- **🎯 Altersklassen jetzt einheitlich (eine Quelle für alles)**: Die Wettkampfklasse eines Schützen wird jetzt überall aus derselben, im KM-Bereich gepflegten Altersklassen-Tabelle abgeleitet — beim Melden, in der KM-Orga-Übersicht, bei der Mannschaftsbildung und in den Startlisten inkl. PDF. Zuvor rechnete jede Seite eigenständig (und teils widersprüchlich). Grundlage ist immer das Jahr der jeweiligen Saison, nicht mehr das aktuelle Kalenderjahr
- **🎯 Klasse wird bei der Meldung festgehalten**: Beim Melden wird die passende Altersklasse ermittelt und mit der Meldung gespeichert. Folgeseiten zeigen genau diese Klasse an, statt sie neu zu berechnen
- **🎯 Auflage/Freihand & Kreis-Sonderregel berücksichtigt**: Freihand nutzt die Herren-/Damen-Klassen, Auflage die Senioren-Klassen. Die kreisinterne Ausnahme (bei Auflage 1.41/1.11 dürfen 21- bis 40-Jährige als Herren/Damen I starten) ist abgebildet — mit korrektem Hinweis, dass dies für die Kreismeisterschaft, aber nicht für die Landesmeisterschaft gilt
- **🎯 Altersgenehmigung für junge Schützen**: Neue Option „Altersgenehmigung vorhanden" in der Schützenverwaltung. Damit dürfen 10-/11-Jährige mit Luftgewehr (offiziell ab 12) starten und werden in der Schülerklasse 12–14 gewertet
- **🐛 PDF-Altersklassen korrigiert**: In den Startlisten-PDFs wurde die Altersklasse teils nach dem aktuellen Kalenderjahr statt nach dem Saisonjahr berechnet — das ist behoben
- **💬 Verständliche Hinweise bei KI-Problemen**: Wenn die automatische Startlisten-Erstellung oder die Foto-/Handzettel-Erkennung (Google Gemini) mal nicht klappt, erscheint jetzt eine klare Meldung mit Handlungsempfehlung — z. B. „KI-Dienst gerade überlastet, bitte in ein bis zwei Minuten erneut versuchen" oder „Tageslimit erreicht, morgen erneut versuchen". Vorher blieb der Fehler teils unsichtbar oder verwies irreführend auf den API-Schlüssel
- **🔑 Support-Code-Generierung wieder da**: Vereinsvertreter können unter „Support-Zugang generieren" wieder einen zeitlich begrenzten Code erzeugen und dem Administrator schicken
- **🗑️ Änderungsprotokoll aufräumbar**: Administratoren können alte Protokoll-Einträge bis zu einem Stichtag löschen (z. B. vor Saisonbeginn)
- **🧹 Startgelder & Startlisten nach Saison**: Die Startgelder-Übersicht zählt nur noch Mannschaften der gewählten Saison (statt aller eines Jahres); die Startlisten-Übersicht lässt sich für alle vorhandenen Jahre auswählen und filtert korrekt nach Saison
- **🔤 Anzeigefehler behoben**: Falsch kodierte Umlaute/Symbole im Admin-Bereich (z. B. „MannschaftsfÃ¼hrer") werden wieder korrekt dargestellt
- **⏱️ Automatische Abmeldung vereinheitlicht (technisch)**: Ein überflüssiger, ins Leere laufender zweiter Abmelde-Timer wurde entfernt; es bleibt der eine funktionierende mit sichtbarer Restzeit
- **🐛 Anmeldefehler in KM-Ansichten behoben (401)**: Einige KM-Seiten (u. a. die Übersicht) luden Daten teils ohne gültiges Anmelde-Token und liefen dann auf „nicht angemeldet". Die Anmeldung wird jetzt zuverlässig mitgeschickt — auch direkt nach dem Laden einer Seite, bevor die Sitzung vollständig hergestellt ist
- **🐛 Flackern in der KM-Übersicht behoben**: Beim Öffnen erschienen kurz alle Meldungen des Jahres und erst nach der Saison-Auswahl die passenden. Jetzt werden Meldungen erst nach Auswahl der Saison geladen — kein Zwischenstand mehr
- **🔒 Wartungsbereich geschützt**: Die System-Initialisierungsseite (KM) ist jetzt nur noch für Administratoren und die KM-Organisation zugänglich; die Altersklassen-Migration ist ausschließlich für Administratoren sichtbar
- **🔗 GitHub-Link im Footer**: Der Quellcode des Projekts ist jetzt direkt aus der Fußzeile erreichbar
- **📣 Meldefenster-Hinweis auf der Startseite**: Ganz oben (über dem Logo, auch mobil zuerst sichtbar) erscheint jetzt automatisch ein Hinweis, solange eine Meldung möglich ist — z. B. „RWK: Meldung möglich bis 15.09." oder „KM: Meldung möglich bis 02.09.". Nach Ablauf wird noch eine Woche „Anmeldung beendet seit …" angezeigt, danach blendet sich der Hinweis von selbst aus
- **🗓️ RWK-Meldeschluss pflegbar**: In der Saisonverwaltung kann beim Status „Anmeldung möglich" ein Meldeschluss-Datum hinterlegt werden. Dieses steuert den Meldefenster-Hinweis auf der Startseite
- **🐛 KM-Meldung bearbeiten repariert**: Das Ändern einer bestehenden Meldung (LM-Teilnahme, Anmerkung, VM-Ergebnis) lief bisher ins Leere, weil serverseitig keine Bearbeiten-Funktion vorhanden war — jetzt werden Änderungen korrekt gespeichert (mit Anmelde- und Rechteprüfung)
- **🔒 Weitere KM-Schnittstellen abgesichert**: Foto-/Ergebnis-Erkennung, PDF-/Listen-Export, David21-Export und das Laden von Meldungen und Ergebnissen erfordern jetzt eine Anmeldung mit KM-Berechtigung. Ein ungenutztes, ungeschütztes Reparaturskript für Meldungen wurde entfernt
- **⏱️ Automatische Abmeldung entschlackt**: Es gab zwei parallele Timer — einer davon zeigte nur eine Warnung und rief eine gar nicht vorhandene Funktion auf. Dieser überflüssige Mechanismus wurde entfernt; es bleibt der eine, funktionierende Abmelde-Timer mit sichtbarer Restzeit
- **🧹 Projekt weiter entschlackt**: Weitere ungenutzte Komponenten und veraltete Arbeitsnotizen entfernt; doppelte Hilfsfunktionen zur Vereinszuordnung vereinheitlicht; überflüssige Datenbankabfragen reduziert
- **🏗️ Große TypeScript-Grundsanierung (abgeschlossen)**: Die gesamte Codebasis wurde systematisch typsicher gemacht — TypeScript-Meldungen von ~3860 auf **0** reduziert. Ziel: langfristige Wartbarkeit, weniger versteckte Laufzeit-Bugs, schnelleres und sichereres Weiterentwickeln
- **✅ Komplett sauber (0 TypeScript-Fehler) in allen Bereichen**: Schießnachweis, Vereinsbereich, Kern (Typen/Utils), Services, UI-Komponenten, Kreismeisterschaft (KM), KM-Organisation, Admin, öffentliche RWK-Tabellen, API-Routen und alle übrigen App-Seiten
- **📦 Keine funktionalen Änderungen an bestehenden Features**: Design und Bedienung bleiben unverändert — es wurden Typen ergänzt, toter Code entfernt und mehrere echte Bugs behoben
- **🐛 Bugfix Ergebnis-Speicherung (API)**: In einer Server-Route zum Speichern von Ergebnissen wurde ein Zeitstempel falsch erzeugt (`FieldValue` war zur Laufzeit nicht verfügbar) — hätte beim Speichern einen Fehler ausgelöst; korrigiert
- **🐛 Bugfix Rollenvergabe (API)**: Ein Prüf-Aufruf (`exists`) war als Funktion statt als Eigenschaft verwendet — hätte die Rollenvergabe abbrechen können; korrigiert
- **🐛 Bugfix Safari-PDF**: Die Abbruch-Rückfrage beim PDF-Export unter Safari war fehlerhaft typisiert — korrigiert
- **🐛 Bugfix KM-Ergebnis-Import**: Der Fortschrittsdialog beim Foto-/PDF-Batch-Import verlor bei jedem Schritt interne Zustandsinfos (z.B. den Pausengrund bei API-Limit) — jetzt bleibt der Zustand korrekt erhalten
- **🐛 Bugfix Zeitungsbericht (Admin)**: Zugriff auf eine nicht vorhandene Variable in einem Fallback-Pfad korrigiert
- **🐛 Bugfix Handzettel-Generator**: Druck-/Style-Zugriffe und die Schützen-Auflösung robuster gemacht
- **🧹 Toter Code entfernt**: mehrere tausend Zeilen ungenutzte Legacy-Funktionen (u.a. zwei alte Ergebnis-Seiten mit zusammen ~3300 Zeilen), veraltete Alternativ-Versionen und verwaiste Komponenten — jeweils vorher geprüft, dass sie nirgends verwendet werden
- **🔧 Zentrale Typen vereinheitlicht**: Nutzer-Berechtigungen (Rollen je Verein/Kreis/Plattform) und Schützen-/Team-Datenfelder (u.a. KM-Startrechte, KM-Verein) sauber abgebildet — Grundlage für konsistentere Daten
- **📝 Nachvollziehbarkeit**: Jede Reparatur wurde in kleinen, thematischen Schritten festgehalten
- **📋 Vermerkte Empfehlungen fürs nächste Update** (kein Fehler, aber Aufräumbedarf): Sentry-Tracing auf die neue API migrieren; `send-email`-Empfängerzählung prüfen
- **✅ Umgesetzt**: Die zuvor vorgemerkte Zusammenführung der Mitgliederlisten (Vereinsbereich RWK + KM) ist in dieser Version realisiert — siehe „Zentrale Mitgliederliste (RWK + KM)“ oben

---

## Version 3.0.0
- **👥 Zentrale Mitgliederliste (RWK + KM)**: Es gibt jetzt EINE gemeinsame Mitgliederliste unter `/mitglieder` für beide Bereiche — ein Datenbestand, eine Ansicht. Die Liste zeigt alle Stammdaten inkl. Mitgliedsnummer, Altersklassen (Auflage/Freihand) fürs aktuelle Sportjahr sowie Kontaktdaten (E-Mail, Telefon, Ort); jeder Bereich nutzt daraus, was er braucht. Mit Anzahl-Anzeige, Suche, Sortierung und mobiltauglicher Darstellung (Tabelle am Desktop, Karten am Handy)
- **🏢 Vereinsfilter statt gemischter Liste**: Wer mehreren Vereinen zugeordnet ist, wählt oben gezielt einen Verein — keine vermischte Ansicht mehr. Bei nur einem Verein wird dieser automatisch verwendet
- **📥 Mitcom-Import bei den Mitgliedern**: Der Excel-Import ist von der Vereinsseite in die zentrale Mitgliederverwaltung umgezogen (`/mitglieder/import`) und importiert in den aktiven Verein
- **🔐 Neue abgesicherte Mitglieder-API**: Anlegen, Bearbeiten und Löschen laufen ausschließlich über eine serverseitig geschützte Schnittstelle (`/api/members`). Die Berechtigungen werden verbindlich auf dem Server geprüft — nicht mehr nur in der Oberfläche
- **👤 Klare Rollen für die Mitgliederverwaltung**: Admin und KM-Organisation sehen und verwalten alle Vereine; Sportleiter verwalten ihre zugeordneten Vereine (RWK + KM + Mitglieder); Mannschaftsführer tragen weiterhin nur RWK-Ergebnisse ein
- **🗑️ Sanftes Löschen mit Sicherheitsnetz**: Beim Entfernen eines Mitglieds wird es deaktiviert und aus allen aktiven Mannschaften (RWK und KM) genommen — bereits erfasste Ergebnisse und Meldungen bleiben erhalten, und der Vorgang wird protokolliert
- **🧭 Aufgeräumte Einstiege**: Die bisherigen getrennten Listen (Vereinsbereich „Schützen“, KM „Mitglieder“, KM-Orga „Alle Mitglieder“) führen jetzt alle zur zentralen Liste. Im Dashboard erscheint die Mitglieder-Kachel nur mit passender Berechtigung, mit Hinweis, dass die Liste für RWK und KM gemeinsam gilt
- **📇 Einheitliches Mitglieder-Datenmodell**: Vereinszuordnung über ein einziges Feld, Kontakt-/Stammdaten (Telefon, Mobil, Adresse) vereinheitlicht; der Mitcom-Import schreibt jetzt konsistent ins gemeinsame Modell
- **🏢 Vereinsverwaltung vereinheitlicht (Multi-Verein)**: Der aktive Verein wird jetzt zentral an einer Stelle verwaltet. Vorher liefen drei getrennte Systeme mit eigenem Gedächtnis nebeneinander — ein Vereinswechsel wirkt jetzt einheitlich über RWK, KM und die Mitgliederliste. Die Vereinsauswahl nach dem Login ist robuster geworden
- **📊 Saisonübergreifende Statistik wieder da**: Die zuvor deaktivierte Auswertung über mehrere Jahre funktioniert wieder — inkl. Zusammenführung mehrerer KK-Saisons und mehrerer Vereinseinträge desselben Schützen. In der Schützensuche wird der Verein angezeigt, um Namensgleiche zu unterscheiden
- **🎨 Statistik-Bereich modernisiert**: Übersicht, Dashboard, Vergleich und saisonübergreifende Statistik im neuen Look — mit Kennzahlen-Kacheln, klaren Filtern und an das App-Design angepassten Diagrammfarben
- **🧭 Modernere Navigation & Startkacheln**: Menüleiste mit deutlicherem aktivem Zustand; die Kacheln der Arbeitsbereich-Auswahl sind einheitlicher; der Schießnachweis ist als eigenständiges Zusatz-Feature abgesetzt
- **🎯 Schießnachweis ist offiziell (kein Beta mehr)**: Kennzeichnung entfernt. Beim Behörden-PDF lässt sich jetzt die Empfänger-Anschrift eintragen (passend für Fensterumschläge), Unterschriftsfelder für Schütze und Vereinsschießsportleiter bleiben erhalten
- **⏱️ Automatische Abmeldung vereinheitlicht**: Die angezeigte Rest-Zeit bis zur Abmeldung stimmt jetzt überall mit der tatsächlichen Abmeldung überein (vorher konnten zwei Anzeigen abweichen)
- **🔒 Sicherheitslücken geschlossen (Mitglieder-Daten)**: Ungeschützte interne Schnittstellen entfernt bzw. abgesichert, über die Mitgliederdaten ohne Anmeldung abrufbar oder änderbar gewesen wären. Das Laden der Schützenliste erfordert jetzt eine Anmeldung und liefert nur die Vereine, für die man berechtigt ist; das Löschen prüft jetzt zuverlässig die Berechtigung
- **📥 Mitglieder-Import repariert**: Der Link „Mitglieder importieren" im KM-Orga-Bereich führte ins Leere (404) — er zeigt jetzt korrekt auf den umgezogenen Import
- **✉️ E-Mail-Versand genauer**: Ungültige E-Mail-Adressen werden jetzt vor dem Versand aussortiert und nicht mehr mitgezählt — die Erfolgsmeldung („an X Empfänger gesendet") stimmt jetzt
- **🧩 Vereinszuordnung vereinheitlicht (technisch)**: Die Ermittlung, welche Vereine einem Nutzer gehören, läuft jetzt überall über dieselbe Logik — verhindert unterschiedliche Ergebnisse in verschiedenen Bereichen
- **🧹 Datenmodell weiter bereinigt**: Alle verbliebenen Anlege-/Import-Wege schreiben Mitglieder jetzt einheitlich mit einem einzigen Vereinsfeld (kein doppeltes Alt-Feld mehr)
- **🐛 Bugfix VM-Qualifikation**: In der VM-Übersicht wurde das Qualifikationslimit immer nach „Herren" bewertet — Damen wird jetzt korrekt das Damen-Limit zugeordnet
- **🧹 Weiterer Code-Frühjahrsputz**: Mehrere ungenutzte Alt-Komponenten entfernt (doppelte Onboarding-/Theme-/Wartungs-Bausteine, ungenutztes Suchfeld). Reduziert Ballast, keine sichtbaren Änderungen
- **📉 Sentry im Live-Betrieb sparsamer**: Detail-Aufzeichnung (Tracing) in Produktion auf 10% reduziert (spart Ressourcen, in der Entwicklung weiterhin vollständig)
- **🧹 Social Training & Premium entfernt**: Die nicht mehr genutzten Bereiche Social Training (Trainingsgruppen, Duelle, Live-Wettkämpfe, Community-Profile) und die Premium-/Bezahl-Reste wurden vollständig aus der App entfernt. Schlankere, fokussierte Anwendung
- **🔒 Weitere Sicherheitslücken geschlossen**: Mehrere interne Schnittstellen, über die ohne Anmeldung Daten hätten massenhaft gelöscht oder Berechtigungen manipuliert werden können, wurden entfernt bzw. mit Anmelde- und Rechteprüfung abgesichert. Die Registrierung legt Berechtigungen jetzt nur noch für das eigene Konto an

---

## Version 2.8.0
- **🧹 Große Code-Bereinigung**: Toten und veralteten Code entfernt (~3850 Zeilen) — alte Suffix-Duplikate (`page-fixed`, `page_new`, `page-modified`, `page-clean`, `page-with-*`), doppelte PDF-/Zertifikat-Basisdateien, Pages-Router-Rest `_app.tsx`, ungenutzte UI-Varianten (enhanced-/improved-card, native-/android-button) und toter Context
- **🔧 Logger-Imports bereinigt**: In 479 Dateien pauschal eingefügte, ungenutzte `secure-logger`-Importe entfernt bzw. auf tatsächlich genutzte Funktionen reduziert — rein auf Import-Ebene, keine Funktionslogik verändert
- **🐛 Bugfix Vereins-Migration**: Nicht existierende `secureLogger.logError`-Aufrufe korrigiert (hätten zur Laufzeit einen TypeError ausgelöst und die Migration abgebrochen)
- **✅ Qualität**: Neues `npm run typecheck`-Skript; TypeScript-Meldungen um über 1200 reduziert (~3860 → ~2645) ohne funktionale Änderungen
- **📦 Keine funktionalen Änderungen**: Diese Version ist reine Wartung/Aufräumung — alle Features verhalten sich unverändert

## Version 2.7.2
- **🔄 Update-Hinweis verbessert**: Bei neuer Version wird jetzt die richtige Tastenkombination angezeigt (Strg+Shift+R unter Windows/Linux, Cmd+Shift+R am Mac) — ein normales F5 reicht nicht. Der „Aktualisieren“-Button leert zusätzlich Cache und Service Worker für ein echtes Neuladen
- **🐛 PDF-Export Absturz behoben**: Der Behörden-Nachweis brach bei Einträgen mit fehlenden Feldern (z.B. Disziplin/Standort) still ab — jetzt robust gegen unvollständige Datensätze
- **🎨 PDF-Design modernisiert**: Farbiges Kopfband, Info-Karten für Persönliche Daten und Schießtätigkeit, KI-Begleittext in eigener Box
- **📊 PDF-Tabelle über AutoTable**: Saubere Kopfzeile mit Zebra-Streifen statt handgezeichneter Linien — die verrutschte Trennlinie in der ersten Zeile ist behoben
- **📄 Seitenfußzeile**: Jede PDF-Seite hat jetzt eine Fußzeile mit Seitenzahl ("Seite x von y")
- **📥 CSV-Export Excel-kompatibel**: UTF-8-BOM und CRLF-Zeilenenden ergänzt — Umlaute (ä, ö, ü, ß) werden in Excel korrekt dargestellt
- **🔄 CSV-Import repariert**: Import erkennt jetzt automatisch CSV und JSON — die eigene exportierte CSV kann wieder eingelesen werden

## Version 2.7.1
- **📱 Android App 1.0.0**: Erste offizielle Vollversion im Google Play Store
- **🏆 KM Mannschaftsregeln**: Komplett überarbeitete Generierung nach NSSV-Disziplinenplan und Kreisausschreibung
- **🔀 Auflage Mannschaften**: Senioren 0, I-II, III-VI jeweils m/w gemischt; Kreisintern Junioren I/II m/w + Schützen I/Damen I zusammen
- **🎯 Freihand Mannschaften**: Schüler/Jugend m/w gemischt, Junioren I+II zusammen (Geschlecht getrennt), Herren/Damen getrennt
- **⚡ KI-Generierung pro Disziplin**: Optional nur für eine gewählte Disziplin generieren statt alle
- **🏷️ Beta-Hinweis**: KI-Generierung als Beta gekennzeichnet
- **📋 Disziplinen sortiert**: spoNummer-Sortierung in KM Meldungen und Mannschaften
- **🐛 Schützen-Deduplizierung entfernt**: Doppelt existierende Schützen (z.B. RWK + KM Verein) werden nicht mehr fälschlich ausgeblendet
- **🐛 KM Meldungen Ladefix**: `sortedSaisons` wurde vor Deklaration verwendet — behoben
- **🐛 KM Collection-Name**: Generate-Route findet jetzt korrekt `km_meldungen_2027_kk` statt `km_meldungen`
- **🗑️ Sofortiges Löschen**: Meldungen und Mannschaften verschwinden sofort aus der Liste (optimistic update)
- **📱 Mannschaften Layout**: Buttons bleiben bei kleinen Fenstern innerhalb der Card
- **💡 Manuell erstellen**: Button ausgegraut wenn keine Disziplin gewählt + Hinweistext
- **🔓 Login bereinigt**: Social Training entfernt aus Login-Texten
- **📸 Schießnachweis Zehntel-Fix**: Ganze Ringe und Zehntel getrennt angezeigt (immer .0 bei ganzen Zahlen)
- **🔄 Wizard Reset-Button**: Ergebnis wird beim Zurückgehen automatisch zurückgesetzt
- **⚠️ Scheiben-Scanner Hinweis**: Zeigt fehlende Schüsse an und bietet direkt weitere Aufnahme an
- **📐 DigitalAnlage Buttons**: Fotografieren/Galerie-Buttons untereinander gestapelt
- **🔧 Serien-Datentyp**: Scheiben-Scanner erzeugt korrekte Schuss-Objekte statt roher Arrays
- **🔢 Schussanzahl Default**: Erste verfügbare Schussanzahl wird automatisch voreingestellt

## Version 2.7.0 
- **📥 Mannschafts-Umbau**: Neuer Dialog zum Auflösen und Neuordnen von Mannschaften mit selektiver Ergebnis-Übertragung
- **🔧 Team-Verwaltung in Substitutions-Seite**: Inline-Umbenennen, Löschen und Umbauen direkt in der Übersicht
- **🔍 Ersatzschütze Namenssuche**: Suchfeld im Dialog zum schnellen Finden des Ersatzschützens
- **🐛 RWK Einzelrangliste**: Substitutionen werden jetzt liga-spezifisch gefiltert — Schütze in anderer Liga wird nicht mehr fälschlicherweise ausgeblendet
- **🐛 RWK Einzelrangliste**: Alle Schützen werden jetzt direkt aus Scores geladen — kein Aufklappen der Mannschaft mehr nötig
- **📊 KKG Gesamtliste**: Filtert korrekt nach Liga-IDs statt leagueType — keine KKP-Vermischung mehr
- **🔢 KM dynamisches Sportjahr**: Alle KM-Seiten berechnen das Sportjahr automatisch (ab 1. Juli → Folgejahr)
- **📋 KM Disziplinen**: Jahresunabhängig — werden nach Typ der Saison gefiltert, kein manuelles Initialisieren mehr nötig
- **🔒 KM Meldungen**: Nur noch aktive Saisons im Dropdown, archivierte ausgeblendet
- **🎯 KM Auflage-Regel**: Sonderregelung Kreisverband — alle ab 15 dürfen an KM Auflage teilnehmen (nicht LM-berechtigt)
- **🗑️ KM Meldung löschen**: Neue API-Route `/api/km/meldungen/[id]` für das Löschen einzelner Meldungen
- **📋 Substitutions Liga-Filter**: Zeigt nur Ersatzschützen der gewählten Saison/Liga an
- **🧹 Social Training entfernt**: Aus Dashboard-Auswahl, Navigationen, Handbuch, Schießnachweis
- **📄 Updates-Seite entfernt**: Inhalte sind im CHANGELOG.md
- **🔇 Admin bereinigt**: 11 veraltete Seiten gelöscht, Vereinssoftware-Reste entfernt
- **🐛 Login-Fix**: INDIVIDUAL userType blockiert nicht mehr den Zugang wenn clubRoles vorhanden
- **🔄 Versions-Check**: Banner bei veraltetem Browser-Tab — fordert zum Neuladen auf
- **📸 Scheiben-Scanner (Beta)**: KI-basierte Erkennung von Einschusslöchern auf Papierscheiben im Schießnachweis
- **🤖 Zentrale AI-Config**: Gemini-Modell wird zentral in einer Datei konfiguriert — einfache Updates
- **📧 Ergebnis-Mail CC**: Eintragender bekommt jetzt eine Kopie der Ergebnis-Benachrichtigung
- **📱 Schießnachweis Wizard-UI**: Komplett neue mobile-optimierte Eingabe in 4 Schritten statt endlosem Scroll
- **🎯 4 Eingabemethoden**: Schnelleingabe, Serien, Scheibe fotografieren, Ausdruck digitale Anlage
- **🏢 Schießstände aktualisiert**: Alle Vereine des Kreisverbands als Standorte hinterlegt
- **📝 Optionale Felder**: Wetter, Waffe, Munition als aufklappbare Zusatzdetails
- **📥 Mitcom-Import (Verein & Admin)**: Excel-Import für Mitgliedsdaten mit automatischem Matching und Vereinsnummer-Schutz
- **📊 Einträge-Übersicht**: Filter nach Monat, Disziplin, Typ + Sortierung nach Datum/Ergebnis
- **🔢 Zehntel-Anzeige korrigiert**: Ganze Ringe und Zehntel werden überall getrennt und korrekt angezeigt (z.B. 47 ganze Ringe + 49.0 mit Zehntel)
- **🔄 Reset-Button im Wizard**: Ergebnis wird beim Zurückgehen automatisch zurückgesetzt — kein altes Ergebnis mehr beim erneuten Eingeben
- **⚠️ Fehlende Schüsse Hinweis**: Scheiben-Scanner zeigt aktiv an wenn noch Scheiben fehlen und bietet direkt den Upload an
- **📐 Buttons gestapelt**: Fotografieren/Galerie-Buttons untereinander für bessere mobile Bedienbarkeit
- **🔧 Serien-Datentyp Fix**: Scheiben-Scanner erzeugt jetzt korrekte Schuss-Objekte statt roher Zahlenarrays

## Version 2.6.3 
- **🐛 Bugfix Login**: Benutzer mit `userType: INDIVIDUAL` und gleichzeitig gesetzten `clubRoles` werden korrekt zum RWK/KM-Dashboard weitergeleitet
- **🐛 Bugfix Dashboard**: `clubRoles` haben Vorrang vor `userType: INDIVIDUAL`
- **🗑️ Social Training**: Aus Dashboard-Auswahl entfernt

## Version 2.6.2 
- **🔒 API-Sicherheit**: `/api/admin/fix-mitgliedsnummer` jetzt mit Bearer-Token Auth-Check — nur Admin kann die Route aufrufen
- **🐛 excel-import-service**: `unknown` wird nicht mehr auf `male` gesetzt — Geschlecht bleibt `unknown` wenn nicht erkennbar
- **📊 RWK-Tabellen Schnitt**: Schnitt-Spalte basiert jetzt ebenfalls auf dem liga-weiten vollständigen Durchgang — konsistent mit der Sortierung
- **💡 Tooltip Vorschau**: Klammer-Wert `(2513)` hat jetzt einen erklärenden Tooltip beim Hover
- **✅ Geburtsjahr Pflichtfeld**: Beim Anlegen eines neuen Schützen im Vereinsbereich ist ein gültiges Geburtsjahr jetzt Pflicht
- **🎯 Geschlecht vereinheitlicht**: `unknown`-Gender wird überall als `?` angezeigt (statt `-` in km/mitglieder)
- **⚠️ Vereinsnummer-Warnung**: Import warnt wenn kein `clubNumber`-Feld für den Verein gepflegt ist
- **🧹 Aufräumen Admin**: 9 veraltete/einmalige Admin-Seiten entfernt (migrate, migration, migrations, club-migration, dev-setup, import-contacts, km-users, kommunikation, auf-abstieg, captains)
- **🗑️ Vereinssoftware-Reste entfernt**: license-management Seite, Vereinssoftware-Lizenz Checkbox im Benutzerformular entfernt
- **📋 Admin-Navigation bereinigt**: Sidebar nur noch mit aktiv genutzten Seiten
- **🔇 Social Training deaktiviert**: Weiterleitung zur Startseite, aus allen Navigationen entfernt
- **📄 Updates-Seite entfernt**: Inhalte sind im CHANGELOG.md — kein Duplikat mehr
- **🏠 Handbuch bereinigt**: Social Training Tab und Inhalte entfernt
- **🐛 RWK Einzelrangliste**: Schützen die in einer anderen Liga/Disziplin als Ersatzschütze eingetragen sind werden nicht mehr fälschlicherweise aus anderen Ligen gefiltert (Hartmut Kahl Bug)

## Version 2.6.1
- **🐛 Bugfix RWK-Tabellen**: Tabellensortierung basiert jetzt auf dem liga-weit vollständigen Durchgang — ein Team das einen Durchgang mehr eingetragen hat wird nicht mehr vorzeitig nach oben sortiert
- **🔢 Sortierlogik**: Neu berechneter Sortierscore verwendet `leagueCompleteRound` (Minimum aller Teams) statt des individuellen Team-Durchgangs
- **👁️ Vorschau bleibt**: Der Gesamtwert in Klammern (z.B. `(2513)`) wird weiterhin als Vorschau angezeigt — nur die Sortierung ist angepasst

## Version 2.6.0
- **📥 Mitcom-Import**: Vereine können ihre Mitgliederdaten direkt aus der Mitcom-Excel importieren
- **🎯 Automatisches Matching**: Schützen werden per Verbandsnummer oder Name erkannt und aktualisiert
- **👤 Geschlecht & Geburtsjahr**: Werden aus Mitcom übernommen — kein manuelles Nachpflegen mehr
- **🔢 Mitgliedsnummer**: Wird korrekt im Format `08-XXX-XXXX` gespeichert (führende 0 wird automatisch entfernt)
- **🛡️ Vereinsnummer-Prüfung**: Mitglieder anderer Vereine werden beim Import automatisch erkannt und übersprungen — kein versehentliches Überschreiben von Schützen anderer Vereine (z.B. Doppelmitglieder)
- **🏢 Vereinsbereich**: Import unter "Meine Schützen → Mitcom-Import" für jeden Verein selbst
- **🛡️ Admin**: Import mit Vereinsauswahl unter Admin → Stammdaten → Mitcom-Import
- **🔗 KM-Dashboard**: Mitcom-Import Button direkt unter "Mitglieder verwalten" erreichbar
- **🐛 Bugfix Geschlecht**: In `/verein/schuetzen` wurde `unknown` fälschlicherweise als `W` angezeigt — jetzt korrekt `?`
- **🔒 Bugfix Gender-Überschreibung**: Geschlecht wird beim Ergebnis-Eintragen nicht mehr überschrieben (aus v2.5.3 übernommen)
- **⚙️ Nur Excel**: Import ausschließlich per .xls/.xlsx — kein PDF, kein CSV
- **📢 Startseite**: Neuigkeiten-Banner für Version 2.6.0

## Version 2.5.3
- **🐛 Bugfix**: Geschlecht (gender) von Schützen wird beim Ergebnis-Eintragen nicht mehr überschrieben
- **🔒 Datenschutz**: Schützen-Dokumente werden beim Speichern von Ergebnissen nur noch angelegt wenn sie noch nicht existieren – bestehende Daten bleiben unberührt
- **🔧 Refactoring**: `forEach` → `for...of` in `shared-results-complete.tsx` für korrekte async/await-Unterstützung
- **📁 Betroffene Dateien**: `shared-results-complete.tsx`, `verein/ergebnisse/page.tsx`, `rwk-tabellen/page.tsx`

## Version 2.5.2
- **🔒 Sicherheit**: Alle ungeschützten API-Routen mit Auth-Checks versehen (bulk-delete, license-management, substitutions, shooters, set-download-count, send-verification-email, excel-import, assign-roles)
- **🗑️ API**: `/api/repair-substitution` deaktiviert (war einmaliger DB-Fix mit hardcodierten IDs)
- **🛡️ XSS-Fix**: Benutzereingaben in Support-E-Mails werden jetzt sanitisiert
- **⚙️ Middleware**: `securityMiddleware` wird jetzt tatsächlich aufgerufen – Security Headers aktiv
- **🔧 TypeScript**: Alle 120 TS18046-Fehler behoben – `catch (error)` Blöcke überall mit `getErrorMessage()` gesichert
- **🔧 TypeScript**: Ungetypte `reduce({})` Aufrufe in Startlisten, PDF-Export und KM-Seiten mit expliziten Typen versehen
- **🔧 TypeScript**: React-Children-Traversal in `smart-table.tsx` und `ResponsiveTable.tsx` korrekt getyped
- **🎓 Ausbildung**: Grundgerüst für Ausbildungsmodul angelegt (`/ausbildung`) – noch nicht öffentlich verlinkt

## Version 2.5.1.2
- **📧 E-Mail-Verifizierung (Login)**: "Bestätigungs-E-Mail erneut senden"-Button auf der Login-Seite – erscheint automatisch wenn ein Konto noch nicht verifiziert ist
- **🛠️ E-Mail-Verifizierung (Admin)**: Neuer Button direkt im Support-Ticket-Dialog – Verifizierungslink per Firebase Admin SDK generieren und per E-Mail versenden ohne Umweg über die Benutzerverwaltung
- **⚙️ API**: Neue Route `/api/admin/resend-verification` für serverseitiges Generieren von Verifizierungslinks

## Version 2.5.1.1
- **🐛 Duplikat-Ergebnisse**: Doppelte Einträge beim manuellen Hinzufügen werden jetzt blockiert (Prüfung gegen DB, Zwischenliste und gerade gespeicherte Ergebnisse)
- **📧 E-Mail Signatur**: Doppelte Signatur in Benachrichtigungs-E-Mails behoben
- **🔍 Firestore Index**: `orderBy` aus dynamischen Collection-Queries entfernt, clientseitige Sortierung stattdessen (kein manueller Index-Aufwand pro Saison mehr)

## Version 2.5.1
- **🔒 Mannschaften**: Kontaktdaten Mannschaftsführer auch bei laufender Saison bearbeitbar
- **📝 Selektive Sperre**: Alle anderen Felder (Name, Disziplin, Schützen) bleiben bei laufender Saison gesperrt
- **ℹ️ Hinweis im Dialog**: Klarer Hinweis wenn nur Kontaktdaten geändert werden können

## Version 2.5.0
- **🔒 reCAPTCHA**: Umstellung auf v2 Invisible - keine Bildaufgaben mehr beim Login
- **⚡ Login**: Dynamische Sicherheitshinweise mit rotierenden wahrheitsgemäßen Texten
- **📊 Login-Monitoring**: Admin-Widget mit Erfolgs-/Fehlversuche-Statistiken und Fehlergründen
- **🚨 Verdächtige Accounts**: Automatische Erkennung bei ≥3 Fehlversuchen
- **📋 Ereignislog**: Letzte Login-Versuche mit E-Mail (maskiert), Grund und Uhrzeit
- **🏆 RWK-Tabellen**: KKP/KKG Scores werden jetzt korrekt aus allen Collections geladen (Mannschafts-Gesamt 0 Bug behoben)
- **📄 Handzettel**: Abgabetermin dynamisch aus Saison-Name (KK = 15. August, LG = 1. März)
- **📊 Gesamtergebnisliste**: Abgabetermin ebenfalls dynamisch eingefügt
- **👤 Schützen-Namen**: In PDFs jetzt korrekt Vor- + Nachname statt nur Nachname
- **🏢 Handzettel**: Vereinsname des Gastgebers unter 1. Durchgang
- **🔧 TypeScript**: Fehler von ~700 auf 24 reduziert (Code-Qualität)
- **🔒 Firebase Admin**: undefined-Bug in getFirestore() behoben
- **⚡ Services**: Fehlende Imports und Duplicate-Identifier-Fehler behoben

## Version 2.4.8
- **📄 Handzettel**: Abgabetermin dynamisch aus Saison-Name (KK = 15. August, LG = 1. März)
- **📊 Gesamtergebnisliste**: Abgabetermin ebenfalls dynamisch eingefügt
- **👤 Schützen-Namen**: In PDFs jetzt korrekt Vor- + Nachname statt nur Nachname
- **🏢 Handzettel**: Vereinsname des Gastgebers unter 1. Durchgang
- **🔧 TypeScript**: Fehler von ~700 auf 24 reduziert (Code-Qualität)
- **🔒 Firebase Admin**: undefined-Bug in getFirestore() behoben
- **⚡ Services**: Fehlende Imports und Duplicate-Identifier-Fehler behoben

## Version 2.4.7
- *In Entwicklung*

## Version 2.4.6
- *In Entwicklung*

## Version 2.4.5
- **🏢 Admin Teams**: Automatische Namensgenerierung aus Vereinsname + Mannschaftsstärke (römische Zahl)
- **🔧 Admin Teams**: Leerzeichen im Vereinsnamen werden beim Generieren normalisiert
- **➕ Admin Teams**: Mannschaftsstärke "Einzel" als neue Option hinzugefügt
- **⚡ Admin Teams**: Schützen-Liste lädt nicht mehr neu beim Tippen in anderen Feldern
- **📊 Admin Teams**: Altersübersicht zwischen Filter und Tabelle (0–20 / 21–40 / Ab 41 / Unbekannt)
- **👥 Admin Teams**: Anzeige von eindeutigen Schützen UND Gesamtmeldungen (Schützen in mehreren Disziplinen)
- **🏅 Urkunden**: Layout verfeinert und Fehler behoben
- **🎨 Glassmorphism**: CSS-Optimierungen und Micro-Animationen verfeinert

## Version 2.4.4 (21. März 2026)
- **⚡ Startseite**: Skeleton Loading für alle Karten (Updates, Termine, News)
- **📊 Startseite**: Gefühlte Ladezeit deutlich verbessert
- **🔧 Mannschaften**: Speichern-Button Mobile-Fix (requestSubmit statt form-Attribut)
- **🔧 Admin Teams**: 3-Query-Methode für Schützen-Laden
- **➕ Admin Teams**: Neue Mannschaft anlegen möglich
- **🔧 Admin Teams**: getShooterClubId Funktion ergänzt

## Version 2.4.3 (15. März 2026)
- **👥 Mannschaften**: Schützen-Suche nach Vor- und Nachname
- **🔍 Mannschaften**: Anzahl gefundener Schützen im Dialog angezeigt
- **🔧 Mannschaften**: Schützen-Ladelogik auf 3-Query-Methode umgestellt (clubId, rwkClubId, kmClubId)
- **🗓️ Termine**: Bearbeiten-Funktion repariert (Next.js 16 params-Fix)
- **🧹 Termine**: Auto-Cleanup abgelaufener Termine nach 30 Tagen
- **🏠 Startseite**: Hover-Effekt auf Termine-Karte entfernt
- **📱 Portal**: Umbenennung von App zu Portal im Manifest
- **🔒 Sicherheit**: Vercel AI-Training opt-out aktiviert

## Version 2.4.2 (5. März 2026)
- **🔐 Registrierung**: Optionales Name-Feld bei der Registrierung hinzugefügt
- **🏆 Urkunden**: Saison-Auswahl zeigt jetzt alle Saisons (nicht nur laufende)
- **👥 Dashboard**: KM-Karte für KV_KM_ORGA Benutzer wieder sichtbar
- **🐛 Tabellen-Flackern**: Hover-Effekt in User-Management Tabelle behoben
- **📋 Mannschaften**: Status-Anzeige und Legende bei Saison-Auswahl
- **🔒 Mannschaften**: Bearbeitung bei laufender Saison gesperrt (nur RWK-Leiter)

## Version 2.4.1 (17. Februar 2026)
- **✨ UX-Verbesserungen**: Neue UI-Komponenten für bessere Benutzerfreundlichkeit
- **🔘 LoadingButton**: Konsistente Loading-States mit Spinner in allen Buttons
- **⚠️ ConfirmDialog**: Bestätigungs-Dialoge für kritische Aktionen (Löschen)
- **📭 EmptyState**: Schöne leere Zustände statt leerer Tabellen
- **🍞 Breadcrumbs**: Navigation-Pfad für bessere Orientierung
- **📝 FormField**: Inline-Validierung mit sofortigem Fehler-Feedback
- **⏱️ useDebounce**: Optimierte Suche ohne unnötige API-Calls
- **🎯 Liga-weite Durchgangszählung**: Wertung nur bei vollständigen Durchgängen
- **📱 Mobile Optimierung**: Ligalisten-Seite für Smartphones angepasst

## Version 2.4 (16. Februar 2026)
- **🔐 Passwort-Reset**: "Passwort vergessen" Funktion auf Login-Seite hinzugefügt
- **👤 Profil-Verwaltung**: Neue Profil-Seite für Schießnachweis-Benutzer
- **📝 Erweiterte Felder**: Vorname, Nachname, Verein, Kreisverband, Straße, PLZ, Wohnort
- **🔒 Firestore Rules**: Profil-Updates für user_permissions erlaubt
- **🚫 Zugriffskontrolle**: Schießnachweis-Benutzer sehen nur Schießnachweis/Social Training
- **✅ Sicherheit**: INDIVIDUAL userType hat keinen Zugriff auf RWK/KM-Bereiche
- **🔄 Letztes Training wiederholen**: Button zum schnellen Wiederholen des letzten Trainings
- **🎯 Unified Login**: Einheitlicher Login für alle Benutzertypen mit automatischem Routing

## Version 2.4.0 (15. Februar 2026)
- **🎨 Glassmorphism Design**: Modernes, glasiges UI mit Blur-Effekten und sanften Animationen
- **🌈 Neue Farbpalette**: Sanftere Grüntöne im Light Mode, tiefere Farben im Dark Mode
- **✨ Animierte Hintergründe**: Gradient-Shifts und dynamische Farbverläufe
- **💎 Glass-Komponenten**: Cards, Buttons, Inputs mit durchscheinenden Effekten
- **🎭 Verbesserte Schatten**: Tiefere, weichere Schatten für bessere Tiefenwirkung
- **🔄 Smooth Transitions**: Flüssige Animationen und Hover-Effekte überall
- **🌙 Dark Mode Optimierung**: Automatische Anpassung aller Glaseffekte
- **🚀 Next.js 16 Migration**: Upgrade auf Next.js 16.1.6 mit React 19 Kompatibilität
- **⚡ Performance-Optimierung**: Batch Reads für Firebase - 68% weniger Datenbankzugriffe
- **🔧 Code-Refactoring**: Zentrale getShooterClubId() Funktion für konsistente clubId-Verwaltung
- **✅ Inkonsistenzen behoben**: 21 Dateien aktualisiert - einheitliche Shooter-clubId-Logik
- **📦 Wartbarkeit**: Reduzierung von Code-Duplikation durch zentrale Utility-Funktion
- **🎯 Stabilität**: Konsistente Verarbeitung von clubId/rwkClubId/kmClubId in allen Modulen
- **🔒 Sicherheit**: Alle console.log durch secure-logger ersetzt (DSGVO-konform)
- **📊 Firebase Optimierung**: Batch-Read Utility für 90-97% weniger Reads bei RWK-Tabellen

## Version 2.3.12 (09. Februar 2026)
- **📸 KM-Ergebnisse Batch-Import**: Alle Ergebnisse auf einmal per PDF/Foto hochladen
- **🤖 Gemini AI Integration**: Automatische Erkennung von Namen, Ringen und Serien
- **🎯 Namen-Matching**: Intelligente Zuordnung unabhängig von Namensformat (Vorname Nachname / Nachname, Vorname)
- **📊 Serien-Import**: Automatische Berechnung und Speicherung aller Serien (102.3, 104.7, etc.)
- **⚡ Batch-Verarbeitung**: 64 PDFs in einem Request - nur 1 API-Call statt 64
- **🗑️ Ergebnisse löschen**: Löschen-Button speichert jetzt korrekt in Datenbank
- **🌙 Dark-Mode**: Optimierte Darstellung für KM-Ergebnisse Seite

## Version 2.3.11 (30. Januar 2026)
- **📄 KM-Meldungen PDF-Export**: Neuer Button zum Exportieren der Meldungen als PDF-Datei
- **🔢 Nummerierte Meldungen**: PDF enthält fortlaufende Nummerierung (1-n) für bessere Übersicht
- **🎯 Perfekt für KKP**: Ideal für Disziplinen ohne Startlisten - einfach Meldungen als PDF exportieren
- **📊 Gefilterte Exporte**: PDF berücksichtigt aktuelle Filter (Verein, Disziplin, Suche)
- **📱 Responsive Design**: Button funktioniert auf Desktop und Mobile optimal

## Version 2.3.10 (24. Januar 2026)
- **🔧 Ersatzschützen-Verbesserung**: Ersetzte Schützen werden automatisch aus Einzelranglisten ausgeblendet
- **📊 Sortierung korrigiert**: Ersatzschützen nach Gesamtpunktzahl, normale Schützen nach Durchschnitt
- **🏷️ Substitution-Badges**: Verbesserte Anzeige von Ersatzschützen in Mannschaftstabellen
- **🎯 Automatische Erkennung**: System erkennt ersetzte Schützen über team_substitutions Datenbank
- **📱 Konsistente Darstellung**: Einheitliche Behandlung in Desktop-, Mobile- und PDF-Ansichten

## Version 2.3.9
- Vorherige Verbesserungen und Bugfixes

---

*Entwickelt mit ❤️ für den deutschen Schießsport – KSV Einbeck*
