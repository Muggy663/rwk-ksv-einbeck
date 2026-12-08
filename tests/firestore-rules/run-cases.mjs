// Führt alle Testfälle gegen den lokalen Firestore-Emulator aus, einmal je Rules-Datei.
// Muss unter `firebase emulators:exec` laufen (setzt FIRESTORE_EMULATOR_HOST). Siehe test.ps1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, setLogLevel } from 'firebase/firestore';
setLogLevel('silent');
import { USERS, SEED } from './fixtures.mjs';
import { CASES } from './cases.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const RULE_FILES = {
  aktuell: path.join(repo, 'firestore.rules'),
  kandidat: path.join(repo, 'firestore.rules.vorschlag'),
};
const only = process.env.ONLY_CASE ? new RegExp(process.env.ONLY_CASE) : null;

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('FIRESTORE_EMULATOR_HOST fehlt: nur über test.ps1 / firebase emulators:exec starten.');
  process.exit(2);
}
const [host, portStr] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
const PROJECT = 'demo-rwk';
if (!PROJECT.startsWith('demo-')) throw new Error('Nur demo- Projekte erlaubt');

async function seed(testEnv) {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    for (const u of Object.values(USERS)) {
      if (u.uid && u.perms) await setDoc(doc(db, 'user_permissions', u.uid), { email: u.email, ...u.perms });
    }
    for (const [coll, docs] of Object.entries(SEED)) {
      for (const [id, data] of Object.entries(docs)) await setDoc(doc(db, coll, id), data);
    }
  });
}

function ctxFor(testEnv, u) {
  if (!u.uid) return testEnv.unauthenticatedContext();
  return testEnv.authenticatedContext(u.uid, { email: u.email, email_verified: true });
}

async function runAll(label, rulesPath) {
  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { host, port: Number(portStr), rules: fs.readFileSync(rulesPath, 'utf8') },
  });
  const out = {};
  for (const c of CASES) {
    if (only && !only.test(c.id)) continue;
    await seed(testEnv);
    const db = ctxFor(testEnv, USERS[c.user]).firestore();
    let res;
    try {
      await c.op(db, USERS[c.user]?.uid ?? null);
      res = 'ALLOW';
    } catch (e) {
      res = (e && (e.code === 'permission-denied' || /PERMISSION_DENIED|permission/i.test(String(e.message)))) ? 'DENY' : `ERROR: ${String(e.message).slice(0, 120)}`;
    }
    out[c.id] = res;
  }
  await testEnv.cleanup();
  console.log(`[${label}] ${Object.keys(out).length} Fälle ausgeführt`);
  return out;
}

const result = {};
for (const [label, p] of Object.entries(RULE_FILES)) result[label] = await runAll(label, p);

// Auswertung
const rows = [];
let kandidatAbweichungen = 0;
for (const c of CASES) {
  if (only && !only.test(c.id)) continue;
  const cur = result.aktuell[c.id], cand = result.kandidat[c.id];
  const ok = cand === c.soll || (c.vorbestehend && cand === cur);
  if (!ok) kandidatAbweichungen++;
  rows.push({ id: c.id, typ: c.typ, bereich: c.area, test: c.desc, nutzer: USERS[c.user].label, soll: c.soll, docSoll: c.docSoll || null, aktuell: cur, kandidat: cand, kandidatOk: ok, vorbestehend: !!c.vorbestehend });
}
fs.mkdirSync(path.join(here, 'ergebnis'), { recursive: true });
fs.writeFileSync(path.join(here, 'ergebnis', 'ergebnis.json'), JSON.stringify(rows, null, 2));

const sym = r => (r === 'ALLOW' ? 'ja' : r === 'DENY' ? 'NEIN' : r);
let md = '# Ergebnis Rules-Tests\n\n| ID | Bereich | Nutzer | Test | aktuell | Kandidat | Soll | OK |\n|---|---|---|---|---|---|---|---|\n';
for (const r of rows) md += `| ${r.id} | ${r.bereich} | ${r.nutzer} | ${r.test.replace(/\|/g, '/')} | ${sym(r.aktuell)} | ${sym(r.kandidat)} | ${sym(r.soll)}${r.docSoll ? ` (Checkliste: ${sym(r.docSoll)})` : ''} | ${r.kandidatOk ? 'ok' : '**ABWEICHUNG**'} |\n`;
fs.writeFileSync(path.join(here, 'ergebnis', 'ERGEBNIS.md'), md);

console.log('\nID | aktuell | kandidat | soll | Nutzer | Test');
for (const r of rows) {
  console.log(`${r.kandidatOk ? ' ' : '!'} ${r.id.padEnd(9)} | ${sym(r.aktuell).padEnd(5)} | ${sym(r.kandidat).padEnd(5)} | ${sym(r.soll).padEnd(5)} | ${r.nutzer.padEnd(34)} | ${r.test.slice(0, 90)}`);
}
// Regex-Prüfung für F: echte Collection-Namen gegen die Regex aus dem Vorschlag-Dokument und gegen den Kandidaten
const echteNamen = ['rwk_scores_2026_KK', 'rwk_scores_2026_LD', 'rwk_scores_2026_KKP', 'rwk_scores_2026_UNKNOWN', 'rwk_scores_2025_KK'];
const docRegex = /^rwk_scores_[0-9]{4}(_[0-9]{2,4})?$/;
const kandRegex = /^rwk_scores_[0-9]{4}_(KK|LD|KKP|UNKNOWN)$/;
console.log('\nF-Regex gegen echte Collection-Namen (Doc-Vorschlag / Kandidat):');
for (const n of echteNamen) console.log('  ' + n.padEnd(26) + docRegex.test(n) + ' / ' + kandRegex.test(n));
console.log(`\nKandidat weicht vom Soll ab: ${kandidatAbweichungen} von ${rows.length}`);
process.exit(kandidatAbweichungen ? 1 : 0);
