// src/app/api/documents/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { 
  getAllDocumentsFromMongo, 
  addDocumentToMongo 
} from '@/lib/db/document-service-mongo';
import { secureLogger } from '@/lib/utils/secure-logger';
import { cleanText } from '@/lib/utils/text-clean';
import { requireAdmin, getOptionalAccess } from '@/lib/auth/api-auth';

// GET /api/documents
export async function GET(request: NextRequest) {
  try {
    const access = await getOptionalAccess(request);
    const all = await getAllDocumentsFromMongo();
    // Serverseitig filtern: Admin sieht alles, Berechtigte sehen aktive eingeschränkte Einträge,
    // alle anderen nur aktive, nicht eingeschränkte Dokumente.
    const documents = access.isAdmin
      ? all
      : all.filter((d) => d.active !== false && (!d.restricted || access.isAuthorized));
    return NextResponse.json({ documents });
  } catch (error) {
    secureLogger.error('Documents GET failed', undefined, 'documents-api');
    return NextResponse.json(
      { error: 'Fehler beim Lesen der Dokumente' },
      { status: 500 }
    );
  }
}

// POST /api/documents
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const body = await request.json();
    
    // Sichere Input-Validierung (Texte unverändert speichern, nur bereinigen)
    const document = {
      title: cleanText(body.title, 200),
      description: cleanText(body.description, 2000, true),
      path: cleanText(body.path, 500),
      category: cleanText(body.category, 50),
      date: cleanText(body.date, 50),
      fileType: cleanText(body.fileType, 50),
      fileSize: cleanText(body.fileSize, 50),
      active: body.active !== undefined ? body.active === true : true,
      restricted: body.restricted === true
    };
    
    // Validiere erforderliche Felder
    if (!document.title || !document.path) {
      secureLogger.warn('Missing required fields in document creation', 'documents-api');
      return NextResponse.json(
        { error: 'Titel und Pfad sind erforderlich' },
        { status: 400 }
      );
    }
    
    // Pfad nur relativ oder https (kein javascript:/data:-Link)
    if (!/^(\/(?!\/)|https:\/\/)/.test(document.path)) {
      return NextResponse.json({ error: 'Ungültiger Pfad' }, { status: 400 });
    }

    const newDocument = await addDocumentToMongo(document as any);
    
    if (!newDocument) {
      return NextResponse.json(
        { error: 'Fehler beim Hinzufügen des Dokuments' },
        { status: 500 }
      );
    }
    
    return NextResponse.json(newDocument);
  } catch (error) {
    secureLogger.error('Document creation failed', undefined, 'documents-api');
    return NextResponse.json(
      { error: 'Fehler beim Hinzufügen des Dokuments' },
      { status: 500 }
    );
  }
}
