// POST /api/files/[id]/link
// Liefert einen kurzlebigen signierten Link für eine eingeschränkte Datei (nur für Berechtigte).
import { NextRequest, NextResponse } from 'next/server';
import { getOptionalAccess } from '@/lib/auth/api-auth';
import { createFileLink } from '@/lib/auth/file-link';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    return NextResponse.json({ error: 'Ungültige Datei-ID' }, { status: 400 });
  }
  const access = await getOptionalAccess(request);
  if (!access.uid) {
    return NextResponse.json({ error: 'Anmeldung erforderlich' }, { status: 401 });
  }
  if (!access.isAuthorized) {
    return NextResponse.json({ error: 'Keine Berechtigung' }, { status: 403 });
  }
  try {
    const { exp, sig } = createFileLink(id);
    return NextResponse.json({ url: `/api/files/${id}?exp=${exp}&sig=${sig}` });
  } catch {
    return NextResponse.json({ error: 'Link konnte nicht erstellt werden' }, { status: 500 });
  }
}
