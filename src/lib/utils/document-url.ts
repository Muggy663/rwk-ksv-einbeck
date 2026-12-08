// src/lib/utils/document-url.ts
// Eingeschränkte Dokumente (restricted) werden serverseitig nur mit Anmeldung ausgeliefert.
// Für normale Browser-Links holt der angemeldete Client vorher einen kurzlebigen signierten Link.
import { authFetch } from '@/lib/auth/authFetch';

export async function resolveDocumentUrl(doc: { path: string; restricted?: boolean }): Promise<string> {
  if (!doc.restricted) return doc.path;
  const match = /^\/api\/files\/([0-9a-fA-F]{24})/.exec(doc.path || '');
  if (!match) return doc.path;
  try {
    const res = await authFetch(`/api/files/${match[1]}/link`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      if (typeof data.url === 'string') return data.url;
    }
  } catch {
    // Fallback: normaler Pfad (der Server antwortet dann mit 401/403)
  }
  return doc.path;
}
