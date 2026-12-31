# 🎯 RWK Einbeck App

**Version: 3.6.4** | **Android: 1.0.0** | **27.12.2026**

> **Digitale Plattform für den deutschen Schießsport**

Eine vollständig digitale Lösung für Rundenwettkämpfe (RWK), Kreismeisterschaften (KM) und den digitalen Schießnachweis. Automatische Tabellen, KI-gestützte Ergebniserfassung und moderne Vereinsverwaltung.

[![Version](https://img.shields.io/badge/Version-3.6.4-green?style=for-the-badge)](#)
[![Tech Stack](https://img.shields.io/badge/Tech-Next.js_16_+_Firebase-blue?style=for-the-badge)](#)
[![Design](https://img.shields.io/badge/Design-Glassmorphism-purple?style=for-the-badge)](#)

## ✨ Highlights

### 🏆 Klassische Features
- **Vollständige RWK & KM Verwaltung** - Von Meldungen bis Ergebnislisten
- **Zentrale Mitgliederliste (RWK + KM)** - Ein Datenbestand, eine abgesicherte Verwaltung für beide Bereiche
- **Progressive Web App + Native Android** - Funktioniert überall
- **Alle Disziplinen** - KK, LG, LP, Benutzerdefiniert
- **Automatische Tabellen** - Live-Berechnung mit Statistiken
- **Google Gemini AI OCR** - Intelligente Handzettel-Erkennung
- **Schießnachweis** - Digitales Schießtagebuch

## 🚀 Hauptfunktionen

### 🏅 Rundenwettkampf (RWK)
- **Liga-Management** mit flexiblen Schusszahlen
- **Mannschafts-Generierung** automatisch oder manuell
- **Ergebnis-Eingabe** mit Validierung und Plausibilitätsprüfung
- **OCR Handzettel-Erkennung** - Foto hochladen, automatisch auslesen
- **Live-Tabellen** mit Auf-/Abstieg und Statistiken
- **Handzettel-Generator** für Wettkampftage

### 🏆 Kreismeisterschaft (KM)
- **KM-Jahresverwaltung** mit automatischen Collections
- **Meldungen-Verwaltung** mit Inline-Bearbeitung
- **Startlisten-Generierung** nach Disziplinen
- **Ergebnis-Erfassung** für KM-Wettkämpfe
- **Qualifikations-Management** für Landesmeisterschaften
- **Urkunden-Druck** automatisiert

### 🎯 Schießnachweis
- **Digitales Schießtagebuch** für Sportschützen
- **4-Schritt Wizard-UI** — mobile-optimierte Eingabe (Disziplin → Methode → Ergebnis → Details)
- **Training & Wettkampf** Dokumentation
- **4 Eingabemethoden** — Schnelleingabe, Serien, Scheibe fotografieren (Beta), Ausdruck scannen (Beta)
- **Scheiben-Scanner (Beta)** — KI erkennt Einschusslöcher auf Papierscheiben automatisch
- **Import von digitalen Anlagen** — Meyton, Sius, Disag, Sport Quantum
- **Mitcom Excel-Import** — Vereinsmitglieder mit automatischem Matching importieren
- **Cloud-Synchronisation** — Multi-Device-Zugriff
- **Erweiterte Statistiken** — Detaillierte Leistungsanalysen mit Filtern
- **PDF-Export für Behörden** — Offizieller Nachweis für Waffenbehörde

### 📊 Verwaltung & Organisation
- **Zentrale Mitgliederliste** - Gemeinsame Liste für RWK und KM (`/mitglieder`); KM-Ansicht mit Mitgliedsnummer und Altersklassen. Abgesicherte API, rollenbasierter Zugriff und sanftes Löschen (Ergebnisse bleiben erhalten)
- **Disziplinen-Verwaltung** flexibel konfigurierbar
- **Statistik-Dashboard** mit Auswertungen
- **KI-Startlisten Generator V2** - Intelligente Optimierung mit Vereins-Limits
- **Altersklassen-Automatik** - DSB-konforme Berechnung nach Geburtsjahr
- **Live-Tabellen** - Automatische Berechnung nach RWK-Ordnung
- **KM-System** - Vollständige Kreismeisterschafts-Verwaltung
- **Meyton Integration** - Export für elektronische Schießanlagen
- **Google Gemini AI** - Intelligenteste OCR-Erkennung für Handzettel
- **Scheiben-Scanner (Beta)** - KI-basierte Erkennung von Einschusslöchern



## 📱 Verfügbare Versionen

| Platform | Status | Download |
|----------|--------|---------|
| **Web App** | ✅ Produktiv | Vercel Deployment |
| **Android App** | ✅ Produktiv | Google Play Store |
| **Safari (iPhone)** | ✅ Mobile | Vollständig mobil nutzbar |
| **iOS App** | ❌ Nicht geplant | Unrentabel |

## 🌟 Warum RWK Einbeck App?

### ❌ Vorher (Analog)
- Excel-Tabellen manuell pflegen
- Papier-basierte Meldungen
- Keine automatische Auswertung
- Zeitaufwändige Kommunikation
- Manuelle Altersklassen-Berechnung
- Fehleranfällige Startlisten-Erstellung

### ✅ Nachher (Digital)
- **Automatische Berechnung** aller Tabellen und Ranglisten
- **KI-gestützte Ergebnis-Eingabe** via Foto (Handzettel-OCR + Scheiben-Scanner)
- **Mitcom-Import** für Vereinsmitglieder mit automatischer Geschlechts- und Altersklassen-Zuordnung
- **Dynamisches KM-System** — Sportjahr, Altersklassen und Disziplinen berechnen sich automatisch
- **KI-Startlisten Generator** mit automatischer Optimierung und Altersklassen-Berechnung
- **Schießnachweis** mit Wizard-UI für schnelle Eingabe auf dem Smartphone

## 📋 Changelog

Den vollständigen Changelog findest du in der [CHANGELOG.md](./CHANGELOG.md).

**Aktuell: Version 3.6.4 (27.12.2026)** – Die Stände 101 und 102 sind in den Startlisten nur noch für Lichtgewehr und Lichtpistole, die KI und alle manuellen Änderungen halten sich daran. Baut auf 3.6.3.1 (27.12.2026) auf – Die Standauswahl im Startlisten-Tool ist übersichtlicher: Die Häkchen sind die Auswahl, die „Schnellwahl“ setzt nur die Häkchen für einen Bereich. Baut auf 3.6.3 (27.12.2026) auf – Bei der Standauswahl im Startlisten-Tool lassen sich die Sonderstände 101 und 102 zu einem Bereich dazunehmen (z. B. Stand 4 bis 9 plus 101 und 102). Baut auf 3.6.2 (27.12.2026) auf – Das Startlisten-Tool bietet die Stände 1 bis 15 an, mit Schnellwahl „von … bis …“ (z. B. Stand 4 bis 9 für Luftpistole). Baut auf 3.6.1 (27.12.2026) auf – In der Mitgliederliste kann jetzt eine Anmerkung unter dem Namen stehen, die Vereine ändern sie beim Bearbeiten selbst. Baut auf 3.6.0 (27.12.2026) auf – Großes Fehlerbehebungs- und Sicherheits-Update nach einer unabhängigen Prüfung: Exporte (PDF, Excel, CSV) speichern in der Android-App wieder zuverlässig, ohne neue App-Version. Doppelmitglieder bekommen beim Mitcom-Import die Mitgliedsnummer des eigenen Vereins statt der Nummer des Erstvereins, Mitgliedsnummern stehen wie in Mitcom mit führender 0. Termine verrutschen beim Bearbeiten nicht mehr um einen Tag, Meldefenster öffnen sich nicht mehr ungewollt neu, Admin-Rechte und Mailversand sind strenger abgesichert. Beim Bearbeiten einer RWK-Mannschaft warnt die App vor einem möglichen Doppelstart von Doppelmitgliedern, Hilfe-Symbole öffnen sich auch per Fingertipp. Baut auf 3.5.5 (27.12.2026) auf – Die Startlisten-PDFs sehen beim Erstellen und bei den gespeicherten Listen gleich aus und sind immer einzeilig, die Startlisten-Übersicht ist für das Handy überarbeitet und zeigt die zuletzt erstellte Liste oben. Baut auf 3.5.4_w (27.12.2026) auf – Die KM-Orga sieht alle Meldungen nach Disziplin sortiert, mit einer Übersicht der Anzahl je Disziplin. Baut auf 3.5.3.3_w (26.12.2026) auf – Neue Registrierungen brauchen die Sicherheitsabfrage „Ich bin kein Roboter“, Schützen anlegen und Termine aufräumen sind besser abgesichert. Baut auf 3.5.3.2_w (23.12.2026) auf – Auch unter „Mannschaften verwalten“ (KM-Orga und Admin) lassen sich Schützen per Drag and drop oder Auswahlfeld zwischen Mannschaften verschieben, überfüllte Mannschaften werden rot markiert. Baut auf 3.5.3.1_w (23.12.2026) auf – Im Meldeformular der KM erinnert ein Hinweis mit Button daran, nach dem Melden die Mannschaften zu bilden. Baut auf 3.5.3_w (23.12.2026) auf – Sportleiter, KM-Orga und Admin können Schützen in den KM-Mannschaften per Drag and drop (oder Auswahlfeld) in andere Mannschaften verschieben, eine überfüllte Mannschaft wird rot markiert, und die KM-Orga kann die Mannschaften nach Verein filtern. Baut auf 3.5.2_w (20.12.2026) auf – Die KM-Übersicht ist nach Disziplin sortiert, und bei Olympischer Schnellfeuerpistole, KK-Sportpistole und Standardpistole bilden Herren I-V und Damen I-V je eine Mannschaft. Baut auf 3.5.1_w (20.12.2026) auf – Auflage-Mannschaften (Luftgewehr und Luftpistole) gehen jetzt bis Senioren VI, der Spenden-Hinweis im Schießnachweis steht weiter oben. Baut auf 3.5.0_w (20.12.2026) auf – Großes KM-Update: Mannschaften werden mit Vorschau gebildet und lassen sich nach den echten Mannschaftsregeln bearbeiten, nach dem Meldeschluss ändert nur noch die KM-Orga. Das VM-Ergebnis geht mit Zehnteln (Komma oder Punkt). Keine festen Jahreszahlen mehr, neue Saisons funktionieren automatisch. Der Mitcom-Import zeigt vorher jede Abweichung zur Bestätigung. Und: Die App meldet nach fast jeder Aktion zurück, was passiert ist. Baut auf 3.4.4_w (11.12.2026) auf – Schießnachweis speichert auch bei schwachem Netz am Stand zuverlässig (Einträge werden auf dem Gerät gesichert und automatisch nachgereicht). Baut auf 3.4.3_w (09.12.2026) auf – 🎄 Winter-Edition: Schneefall, Lichterkette an der Kopfleiste, Weihnachtsmütze auf dem Logo und Weihnachts- bzw. Neujahrsgrüße mit Countdown auf der Startseite (schaltet sich vom 1.12. bis 6.1. selbst ein und danach wieder aus). Baut auf 3.4.2 (08.12.2026) auf – Hinweis- und Fehlermeldungen werden wieder angezeigt. Baut auf 3.4.1 auf – Luftdruck-Tabellen und Ergebniseingabe wieder mit 5 Durchgängen. Baut auf 3.4.0 (08.12.2026) auf – Großes Stabilitäts- und Sicherheits-Update: Bei schlechter Verbindung zeigt die App überall eine klare Meldung mit „Erneut versuchen“ statt leerer oder falscher Daten, Admin- und Vereinsfunktionen können keine Daten mehr versehentlich löschen oder überschreiben, ungeschützte Server-Schnittstellen sind abgesichert, die Ergebniseingabe sichert noch nicht gespeicherte Ergebnisse auf dem Gerät, die Statistik rechnet korrekt über alle Disziplinen. Baut auf 3.3.11 (23.11.2026) auf – Handy und iPhone: Kopfleiste (Login, Burger-Menü, Hell/Dunkel) bleibt zuverlässig sichtbar, Tabellen laden flüssiger, die Ergebniseingabe hängt nicht mehr an der Serverantwort. Baut auf 3.3.10 (23.11.2026) auf – Die KM-Meldeseite ist ohne Login nicht mehr sichtbar: Wer auf Jetzt melden klickt, wird zum Login geleitet und nach der Anmeldung direkt zur Meldeseite zurückgebracht. Baut auf 3.3.9 (23.11.2026) auf – KM-Mannschaften lassen sich mit „Fest“ sichern und bleiben beim erneuten Generieren unverändert, und Schüler/Jugend in Auflage-Disziplinen bekommen wieder Mannschaften. Baut auf 3.3.8 (23.11.2026) auf – KM-Meldeschluss gilt bis 23:59 Uhr, Vereinsauswahl bei mehreren Vereinen nach dem Neuladen korrigiert, Termin-Seiten und der Button „Leere Mannschaft" repariert, KM-Meldungen serverseitig abgesichert (nur Sportleiter und KM-Orga dürfen melden), mobile Ansicht korrigiert (Auswahllisten, Menü, Dialoge, Buttons). Baut auf 3.3.7 (22.11.2026) auf – KM-Meldung: Die Disziplinen passen jetzt zur gewählten Saison (Luftdruck inkl. Armbrust, Licht und Blasrohr; Kleinkaliber Gewehr; Kleinkaliber Pistole). Baut auf 3.3.6 (22.11.2026) auf – Meldeseite der Kreismeisterschaften lädt wieder für Sportleiter (Saison-Auswahl war wegen einer fehlenden Datenbank-Freigabe leer). Baut auf 3.3.5 (17.11.2026) auf – Ersatzschützen übernehmen die bisherigen Ergebnisse des ersetzten Schützen (Mannschaftstabelle und Einzelrangliste); der Hinweis „Neue Version verfügbar" erscheint nicht mehr immer wieder (alter Zwischenspeicher wird bereinigt). Baut auf 3.3.4 (11.11.2026) auf – Ergebniseingabe lädt Mannschaften und Schützen zuverlässiger (auch bei langsamer Verbindung oder lange geöffneter Seite). Davor 3.3.3 (28.10.2026) auf – Bugfix: In den RWK-Tabellen zeigt der Einzelschützen-Tab bei „Alle Luftdruck Auflage" jetzt wieder die Ergebnisse (die Gesamtliste war an eine alte Saison gebunden und blieb in neuen Jahren leer). Baut auf 3.3.2 (06.10.2026) auf: Liga-Einstellungen (Schusszahl & max. Ringe) jetzt pro Liga ohne Code-Änderung konfigurierbar, neue Disziplinen „Luftpistole Auflage" und „Blasrohr" wählbar, Fix für die Ergebnis-Eingabe in Luftgewehr-Freihand-Ligen (bis 400 Ringe) sowie Reparatur der Liga-Einstellungen-Seite. Baut auf 3.3.1 auf: Admin-Werkzeug für Nutzer-Troubleshooting (E-Mail-Bestätigung, Passwort-Reset, Konto sperren/entsperren), nachgebesserter Weg zur Vereinszugang-Beantragung und kleinere Sicherheitsverbesserungen. Baut auf 3.3.0 auf – Neu dort: Vereinszugang direkt in der App beantragen (Antragsformular + Admin-Freischaltung). Dazu verbesserte Mannschaftsführer-Seite (klickbare Kontakte, Karten-Ansicht mobil), Vereinswechsel auf allen Seiten, ein wichtiger Fix beim Lösch-/Bearbeitungsschutz von Mannschaften (alle Disziplinen) und durchgängige Du-Ansprache. Baut auf 3.2.1 auf: Fehlerbehebungen (Einzelschützen in der Mannschaftstabelle, Auf-/Abstiegs-Vorschläge) und zusätzliche automatische Tests. Davor 3.2.0: Großes Verbesserungs-Release: Terminkalender erneuert (Google/Apple-Kalender-Export, „Heute" deutlich markiert, aufklappbare Termine), PDF-/Excel-/CSV-Export funktioniert jetzt auch in der Android-App, Schießnachweis für Behörden mobil nutzbar und zuverlässiger gespeichert, Ligalisten mit eigenem Zugang und korrektem Saison-Jahresfilter, Support & Feedback zusammengeführt, App-Seite auf GitHub-Download korrigiert, Startseite und Handbuch aktualisiert. Baut auf 3.1.x auf (RWK-Tabellen-Überarbeitung, Statistik-Fixes).

## 📸 Screenshots

### 🏠 Startseite & Navigation
<div align="center">
  <img src="screenshots-play-store/01_Startseite.png" alt="Startseite" width="300">
  <img src="screenshots-play-store/03_Mobile-Navigation.png" alt="Mobile Navigation" width="300">
</div>

### 🏆 RWK-Tabellen & Wettkampf-Management
<div align="center">
  <img src="screenshots-play-store/02_RWK-Tabellen.png" alt="RWK Tabellen" width="300">
  <img src="screenshots-play-store/08_RWK-Tabellen-Detail.png" alt="RWK Tabellen Detail" width="300">
</div>

### 🎯 Vereinsbereich & KM-System
<div align="center">
  <img src="screenshots-play-store/04_Vereinsbereich.png" alt="Vereinsbereich" width="300">
  <img src="screenshots-play-store/05_KM-Meldungen.png" alt="KM Meldungen" width="300">
</div>

### 📊 Dashboard & Dokumente
<div align="center">
  <img src="screenshots-play-store/07_Dashboard-Auswahl.png" alt="Dashboard Auswahl" width="300">
  <img src="screenshots-play-store/06_Dokumente.png" alt="Dokumente" width="300">
</div>

## 📞 Support & Kontakt

- **Issues**: [GitHub Issues](https://github.com/Muggy663/rwk-einbeck/issues)
- **E-Mail**: rwk-leiter-ksve@gmx.de
- **Playstore Beta**: Google Play Store (Beta-Test)
- **Dokumentation**: Siehe `/docs` Ordner
- **Entwickler**: KSV Einbeck RWK-Leiter Marcel Bünger

## 📄 Lizenz & Copyright

**Copyright © 2025-2026 KSV Einbeck. Alle Rechte vorbehalten.**

*Letzte Aktualisierung: 27.12.2026 - Version 3.6.4*

Diese Software ist urheberrechtlich geschützt und ausschließlich für den RWK Einbeck und autorisierte Schützenvereine entwickelt. 

**Alle Inhalte dieser Software, einschließlich:**
- Software-Code und Algorithmen
- Benutzeroberflächen und Design
- Datenbank-Strukturen
- Dokumentation und Texte
- Grafiken und Icons

**sind Eigentum des KSV Einbeck.**

Jede Vervielfältigung, Verbreitung, öffentliche Wiedergabe oder sonstige Nutzung ohne ausdrückliche schriftliche Genehmigung ist untersagt und kann rechtlich verfolgt werden.

### Nutzungsrechte
- ✅ **Erlaubt**: Nutzung durch registrierte Schützenvereine
- ✅ **Erlaubt**: Ansehen des Codes für Lernzwecke
- ❌ **Verboten**: Kommerzielle Nutzung ohne Lizenz
- ❌ **Verboten**: Weiterverteilung oder Kopieren
- ❌ **Verboten**: Reverse Engineering für konkurrierende Produkte

**Für Lizenzanfragen kontaktieren Sie:** rwk-leiter-ksve@gmx.de

---

*Entwickelt mit ❤️ für den deutschen Schießsport*