# Firestore-Rules-Tests (lokal, nur Emulator)

Prüft `firestore.rules` (aktuell) und `firestore.rules.vorschlag` (Kandidat) mit denselben Testfällen.
Läuft ausschließlich gegen den lokalen Emulator mit dem Demo-Projekt `demo-rwk`. Kein Zugriff auf die Cloud, kein Deploy.

Aufruf (Repo-Root): `powershell -NoProfile -ExecutionPolicy Bypass -File tests\firestore-rules\test.ps1`
Voraussetzung: Java 11+ (das Skript nutzt ein portables JDK unter `%LOCALAPPDATA%\rwk-tools\jdk-*`, falls `java` nicht im PATH ist).

- `fixtures.mjs`: Testnutzer und Seed-Daten
- `cases.mjs`: Testfälle (`sec` = Checkliste, `app` = reale Client-Schreibpfade)
- `run-cases.mjs`: Runner, schreibt `ergebnis/ERGEBNIS.md` und `ergebnis/ergebnis.json`
- Einzelne Fälle: `$env:ONLY_CASE='^B2'` vor dem Aufruf setzen.
