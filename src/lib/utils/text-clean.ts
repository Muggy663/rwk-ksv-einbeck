// src/lib/utils/text-clean.ts
// Eingaben, die gespeichert werden, bleiben unverändert (O'Brien bleibt O'Brien):
// nur trimmen, Steuerzeichen entfernen, Länge begrenzen. HTML wird erst bei der Ausgabe maskiert.

/** Entfernt Steuerzeichen (außer Zeilenumbruch/Tab bei multiline), trimmt und begrenzt die Länge. */
export function cleanText(value: unknown, maxLength = 200, multiline = false): string {
  if (value === null || value === undefined) return '';
  const raw = typeof value === 'string' ? value : typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
  const pattern = multiline ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
  return raw.replace(pattern, multiline ? '' : ' ').replace(/ {2,}/g, ' ').trim().substring(0, maxLength);
}

/** Maskiert HTML-Zeichen für die Ausgabe in Mails/HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[c];
  });
}

/** Entfernt Zeilenumbrüche (Header-Injection) für Betreff o. Ä. */
export function singleLine(value: unknown, maxLength = 200): string {
  return cleanText(value, maxLength, false);
}
