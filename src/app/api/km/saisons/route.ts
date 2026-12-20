import { NextRequest, NextResponse } from 'next/server';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';

export async function GET(request: NextRequest) {
  try {
    const snapshot = await adminDb.collection('km_saisons').get();
    let saisons = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    // ?status=aktiv (oder ein anderer Status) filtert wirklich; ohne Parameter bleibt alles wie bisher.
    const statusFilter = request.nextUrl.searchParams.get('status');
    if (statusFilter) {
      const soll = statusFilter.trim().toLowerCase();
      saisons = saisons.filter(s => String((s as { status?: unknown }).status ?? '').toLowerCase() === soll);
    }
    
    return NextResponse.json({
      success: true,
      data: saisons
    }, {
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      }
    });
  } catch (error) {
    logError('Fehler beim Laden der Saisons:', error);
    return NextResponse.json({
      success: false,
      error: getErrorMessage(error)
    }, { status: 500 });
  }
}