// src/app/api/documents/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/utils/secure-logger';
import { requireAdmin, getOptionalAccess } from '@/lib/auth/api-auth';
import { cleanText } from '@/lib/utils/text-clean';
import { 
  getDocumentByIdFromMongo, 
  updateDocumentInMongo, 
  deleteDocumentFromMongo 
} from '@/lib/db/document-service-mongo';

// GET /api/documents/[id]
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const document = await getDocumentByIdFromMongo(id);
    const access = await getOptionalAccess(request);

    // Inaktive bzw. eingeschränkte Dokumente nur für Berechtigte (wie in der Liste).
    if (
      document &&
      !access.isAdmin &&
      (document.active === false || (document.restricted && !access.isAuthorized))
    ) {
      return NextResponse.json({ error: 'Dokument nicht gefunden' }, { status: 404 });
    }
    
    if (!document) {
      return NextResponse.json(
        { error: 'Dokument nicht gefunden' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(document);
  } catch (error) {
    logError('Fehler beim Lesen des Dokuments:', error);
    return NextResponse.json(
      { error: 'Fehler beim Lesen des Dokuments' },
      { status: 500 }
    );
  }
}

// PUT /api/documents/[id]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const { id } = await params;
    const body = await request.json();
    // Nur bekannte Felder übernehmen (kein Überschreiben von Zählern o. Ä.)
    const updatedDocument: Record<string, any> = {};
    const textFields: Record<string, number> = { title: 200, description: 2000, path: 500, category: 50, date: 50, fileType: 50, fileSize: 50 };
    for (const [key, max] of Object.entries(textFields)) {
      if (body[key] !== undefined) updatedDocument[key] = cleanText(body[key], max, key === 'description');
    }
    if (updatedDocument.path !== undefined && !/^(\/(?!\/)|https:\/\/)/.test(updatedDocument.path)) {
      return NextResponse.json({ error: 'Ungültiger Pfad' }, { status: 400 });
    }
    if (body.active !== undefined) updatedDocument.active = body.active === true;
    if (body.restricted !== undefined) updatedDocument.restricted = body.restricted === true;
    
    const document = await updateDocumentInMongo(id, updatedDocument);
    
    if (!document) {
      return NextResponse.json(
        { error: 'Dokument nicht gefunden' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(document);
  } catch (error) {
    logError('Fehler beim Aktualisieren des Dokuments:', error);
    return NextResponse.json(
      { error: 'Fehler beim Aktualisieren des Dokuments' },
      { status: 500 }
    );
  }
}

// DELETE /api/documents/[id]
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const { id } = await params;
    const success = await deleteDocumentFromMongo(id);
    
    if (!success) {
      return NextResponse.json(
        { error: 'Dokument nicht gefunden' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    logError('Fehler beim Löschen des Dokuments:', error);
    return NextResponse.json(
      { error: 'Fehler beim Löschen des Dokuments' },
      { status: 500 }
    );
  }
}