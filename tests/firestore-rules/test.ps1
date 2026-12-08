# Startet den lokalen Firestore-Emulator (Demo-Projekt, kein Zugriff auf die Cloud) und führt die Rules-Tests aus.
# Aufruf:  powershell -File tests\firestore-rules\test.ps1
# Java 11+ wird gebraucht. Gesucht wird ein portables JDK unter %LOCALAPPDATA%\rwk-tools (nur für diesen Prozess).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
  $jdk = Get-ChildItem "$env:LOCALAPPDATA\rwk-tools" -Directory -Filter 'jdk-*' -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $jdk) { throw 'Kein Java gefunden. Temurin JDK 21 (portable) nach %LOCALAPPDATA%\rwk-tools entpacken.' }
  $env:JAVA_HOME = $jdk.FullName
  $env:PATH = "$($jdk.FullName)\bin;$env:PATH"
}
if (-not (Test-Path node_modules)) { npm ci --no-audit --no-fund }

# demo- Projekt-IDs erreichen nie die Cloud. NICHT durch ein echtes Projekt ersetzen.
npx firebase emulators:exec --only firestore --project demo-rwk "node run-cases.mjs"
exit $LASTEXITCODE
