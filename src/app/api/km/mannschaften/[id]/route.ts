// src/app/api/km/mannschaften/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { requireKMSchreibzugriff } from '@/lib/auth/api-auth';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const { id } = await params;
    const body = await request.json();
    const { schuetzenIds } = body;

    if (!id) {
      return NextResponse.json({
        success: false,
        error: 'Mannschafts-ID fehlt'
      }, { status: 400 });
    }

    const teamRef = adminDb.collection('km_mannschaften').doc(id);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists) {
      return NextResponse.json({ success: false, error: 'Mannschaft nicht gefunden' }, { status: 404 });
    }
    // Sportleiter ändern nur Mannschaften des eigenen Vereins (Orga/Admin alle).
    const teamVerein = (teamSnap.data() as any)?.vereinId || (teamSnap.data() as any)?.clubId;
    if (!auth.isOrga && !auth.clubIds.includes(teamVerein)) {
      return NextResponse.json({ success: false, error: 'Diese Mannschaft gehört nicht zu deinem Verein.' }, { status: 403 });
    }

    await teamRef.update({
      schuetzenIds: schuetzenIds || [],
      updatedAt: new Date()
    });

    return NextResponse.json({
      success: true,
      message: 'Mannschaft erfolgreich aktualisiert'
    });

  } catch (error) {
    logError('Fehler beim Aktualisieren der Mannschaft:', error);
    return NextResponse.json({
      success: false,
      error: getErrorMessage(error)
    }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const { id } = await params;

    if (!id) {
      return NextResponse.json({
        success: false,
        error: 'Mannschafts-ID fehlt'
      }, { status: 400 });
    }

    const teamRef = adminDb.collection('km_mannschaften').doc(id);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists) {
      return NextResponse.json({ success: false, error: 'Mannschaft nicht gefunden' }, { status: 404 });
    }
    // Sportleiter löschen nur Mannschaften des eigenen Vereins (Orga/Admin alle).
    const teamVerein = (teamSnap.data() as any)?.vereinId || (teamSnap.data() as any)?.clubId;
    if (!auth.isOrga && !auth.clubIds.includes(teamVerein)) {
      return NextResponse.json({ success: false, error: 'Diese Mannschaft gehört nicht zu deinem Verein.' }, { status: 403 });
    }

    await teamRef.delete();

    return NextResponse.json({
      success: true,
      message: 'Mannschaft erfolgreich gelöscht'
    });

  } catch (error) {
    logError('Fehler beim Löschen der Mannschaft:', error);
    return NextResponse.json({
      success: false,
      error: `Fehler: ${getErrorMessage(error)}`
    }, { status: 500 });
  }
}