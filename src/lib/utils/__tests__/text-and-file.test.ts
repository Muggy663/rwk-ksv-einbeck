import { describe, it, expect } from 'vitest';
import { cleanText, escapeHtml, singleLine } from '../text-clean';
import { detectFileKind, validateFileContent } from '../file-signature';

const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x00, 0x00, 0x00]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0]);

describe('text-clean', () => {
  it('lässt Apostrophe unverändert', () => {
    expect(cleanText("  O'Brien & Söhne ")).toBe("O'Brien & Söhne");
  });
  it('entfernt Steuerzeichen und begrenzt die Länge', () => {
    expect(cleanText('a\u0000b\u0007c')).toBe('a b c'.replace(/ /g, ' '));
    expect(cleanText('x'.repeat(500), 10)).toHaveLength(10);
    expect(cleanText(undefined)).toBe('');
    expect(cleanText({ a: 1 })).toBe('');
  });
  it('behält Zeilenumbrüche bei multiline', () => {
    expect(cleanText('a\nb', 50, true)).toBe('a\nb');
    expect(singleLine('a\r\nBcc: x')).not.toContain('\n');
  });
  it('escapeHtml maskiert', () => {
    expect(escapeHtml('<b>"O\'B" & co</b>')).toBe('&lt;b&gt;&quot;O&#39;B&quot; &amp; co&lt;/b&gt;');
  });
});

describe('file-signature', () => {
  it('erkennt PDF und PNG', () => {
    expect(detectFileKind(pdf)).toBe('pdf');
    expect(detectFileKind(png)).toBe('png');
    expect(detectFileKind(exe)).toBeNull();
  });
  it('verlangt passende Endung und Inhalt', () => {
    expect(validateFileContent('a.pdf', pdf, ['pdf']).ok).toBe(true);
    expect(validateFileContent('a.pdf', exe, ['pdf']).ok).toBe(false);
    expect(validateFileContent('a.png', pdf, ['png', 'pdf']).ok).toBe(false);
    expect(validateFileContent('a.exe', exe, ['pdf']).ok).toBe(false);
    expect(validateFileContent('noext', pdf, ['pdf']).ok).toBe(false);
  });
});
