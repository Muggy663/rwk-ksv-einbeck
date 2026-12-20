// Wächter: In den KM-Quelldateien dürfen keine festen Jahreszahlen (2025 bis 2039) in Code oder
// Strings stehen. Sonst müsste man beim Anlegen einer neuen Saison Code ändern.
// Kommentare werden nicht geprüft. Testdateien (*.test.ts) auch nicht: dort sind Beispieljahre ok.
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';

// Der Test liest viele Dateien: auf langsamen oder ausgelasteten Rechnern braucht er mehr als die üblichen 5 Sekunden
vi.setConfig({ testTimeout: 60000 });
import path from 'node:path';

const WURZEL = path.resolve(__dirname, '..', '..', '..');
const JAHR = /(?<!\d)20(2[5-9]|3[0-9])(?!\d)/;

const ORDNER = [
  'src/app/api/km',
  'src/app/km',
  'src/app/km-orga',
  'src/lib/km',
];
// Dateien direkt in einem Ordner, deren Name mit einem Präfix beginnt.
const PRAEFIX_ORDNER: Array<{ ordner: string; praefix: string }> = [
  { ordner: 'src/lib/services', praefix: 'km-' },
  { ordner: 'src/lib/utils', praefix: 'km-' },
];

// Erlaubte Ausnahmen: nur echte Daten, keine Logik. Jede Ausnahme braucht eine Begründung.
// Schlüssel = Pfad (mit /), Wert = Begründung. Zurzeit gibt es keine.
const AUSNAHMEN: Record<string, string> = {};

function sammle(dir: string, ausgabe: string[]) {
  if (!fs.existsSync(dir)) return;
  for (const eintrag of fs.readdirSync(dir, { withFileTypes: true })) {
    const voll = path.join(dir, eintrag.name);
    if (eintrag.isDirectory()) sammle(voll, ausgabe);
    else if (/\.(ts|tsx)$/.test(eintrag.name) && !/\.test\.(ts|tsx)$/.test(eintrag.name)) ausgabe.push(voll);
  }
}

/** Entfernt Kommentare, lässt Strings (auch mit // darin, z. B. URLs) unberührt. */
export function ohneKommentare(code: string): string {
  let aus = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    const c = code[i];
    const d = code[i + 1];
    if (c === '/' && d === '/') {
      while (i < n && code[i] !== '\n') i++;
    } else if (c === '/' && d === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
        if (code[i] === '\n') aus += '\n';
        i++;
      }
      i += 2;
    } else if (c === '"' || c === "'" || c === '`') {
      const q = c;
      aus += c;
      i++;
      while (i < n && code[i] !== q) {
        if (code[i] === '\\') { aus += code[i]; i++; }
        aus += code[i];
        i++;
      }
      aus += q;
      i++;
    } else {
      aus += c;
      i++;
    }
  }
  return aus;
}

function alleDateien(): string[] {
  const dateien: string[] = [];
  for (const o of ORDNER) sammle(path.join(WURZEL, o), dateien);
  for (const { ordner, praefix } of PRAEFIX_ORDNER) {
    const voll = path.join(WURZEL, ordner);
    if (!fs.existsSync(voll)) continue;
    for (const e of fs.readdirSync(voll, { withFileTypes: true })) {
      if (e.isFile() && e.name.startsWith(praefix) && /\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)) {
        dateien.push(path.join(voll, e.name));
      }
    }
  }
  return dateien;
}

describe('ohneKommentare', () => {
  it('entfernt Zeilen- und Blockkommentare, nicht aber Strings', () => {
    const code = "const a = 'x'; // 2031\n/* 2032 */ const b = 'https://x/2033';";
    const r = ohneKommentare(code);
    expect(r).not.toContain('2031');
    expect(r).not.toContain('2032');
    expect(r).toContain('2033');
  });
});

describe('keine festen Jahreszahlen in KM-Quelldateien', () => {
  it('findet Dateien zum Prüfen', () => {
    expect(alleDateien().length).toBeGreaterThan(20);
  });

  it('enthält keine Jahre 2025 bis 2039 in Code oder Strings (außer begründeten Ausnahmen)', () => {
    const treffer: string[] = [];
    for (const datei of alleDateien()) {
      const rel = path.relative(WURZEL, datei).split(path.sep).join('/');
      if (AUSNAHMEN[rel]) continue;
      const code = ohneKommentare(fs.readFileSync(datei, 'utf8'));
      code.split('\n').forEach((zeile, idx) => {
        if (JAHR.test(zeile)) treffer.push(`${rel}:${idx + 1}: ${zeile.trim().slice(0, 100)}`);
      });
    }
    expect(treffer, `Feste Jahreszahlen gefunden:\n${treffer.join('\n')}`).toEqual([]);
  });

  it('jede Ausnahme hat eine Begründung und die Datei existiert', () => {
    for (const [pfad, grund] of Object.entries(AUSNAHMEN)) {
      expect(grund.length).toBeGreaterThan(10);
      expect(fs.existsSync(path.join(WURZEL, pfad))).toBe(true);
    }
  });
});
