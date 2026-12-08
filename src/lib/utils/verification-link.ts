// src/lib/utils/verification-link.ts
// Prüft, ob ein Bestätigungslink auf eine erlaubte Domain zeigt (verhindert Phishing-Links in Mails).

const ALLOWED_HOSTS = ['rwk-einbeck.de', 'www.rwk-einbeck.de', 'localhost'];
const ALLOWED_SUFFIXES = ['.firebaseapp.com', '.web.app'];

export function isAllowedVerificationLink(link: string): boolean {
  try {
    const url = new URL(link);
    const host = url.hostname.toLowerCase();
    const isLocal = host === 'localhost';
    if (url.protocol !== 'https:' && !(isLocal && url.protocol === 'http:')) return false;
    if (url.username || url.password) return false;
    return (
      ALLOWED_HOSTS.includes(host) ||
      ALLOWED_SUFFIXES.some((s) => host.endsWith(s) && host.length > s.length)
    );
  } catch {
    return false;
  }
}
