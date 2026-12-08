// src/lib/utils/file-signature.ts
// Dateityp serverseitig prüfen: Endung UND Magic-Bytes müssen zusammenpassen.

export type FileKind = 'pdf' | 'jpg' | 'png' | 'webp' | 'heic' | 'xlsx';

/** Erkennt den Dateityp anhand der ersten Bytes. xlsx = ZIP-Container (PK). */
export function detectFileKind(buf: Uint8Array): FileKind | null {
  if (buf.length < 12) return null;
  const startsWith = (sig: number[], offset = 0) => sig.every((b, i) => buf[offset + i] === b);
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'; // %PDF-
  if (startsWith([0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return 'webp'; // RIFF....WEBP
  if (startsWith([0x66, 0x74, 0x79, 0x70], 4)) {
    const brand = String.fromCharCode(buf[8], buf[9], buf[10], buf[11]);
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'heim', 'heis'].includes(brand)) return 'heic';
  }
  if (startsWith([0x50, 0x4b, 0x03, 0x04])) return 'xlsx';
  return null;
}

const EXT_TO_KIND: Record<string, FileKind> = {
  pdf: 'pdf',
  jpg: 'jpg',
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  heic: 'heic',
  heif: 'heic',
  xlsx: 'xlsx',
};

export function fileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx < 0 ? '' : name.slice(idx + 1).toLowerCase();
}

/**
 * Prüft Endung (aus erlaubter Liste, z. B. ['pdf']) und Magic-Bytes gegeneinander.
 * Liefert den erkannten Typ oder eine deutsche Fehlermeldung.
 */
export function validateFileContent(
  fileName: string,
  data: Uint8Array,
  allowedExtensions: string[]
): { ok: true; kind: FileKind } | { ok: false; error: string } {
  const ext = fileExtension(fileName);
  if (!ext || !allowedExtensions.includes(ext)) {
    return { ok: false, error: `Dateiendung nicht erlaubt (erlaubt: ${allowedExtensions.join(', ')})` };
  }
  const expected = EXT_TO_KIND[ext];
  const detected = detectFileKind(data);
  if (!expected || !detected || detected !== expected) {
    return { ok: false, error: 'Dateiinhalt passt nicht zur Dateiendung' };
  }
  return { ok: true, kind: detected };
}
