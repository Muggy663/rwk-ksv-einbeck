import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';

const KM_JAHRE_COLLECTION = 'km_jahre';

export async function GET(_request: NextRequest) {
  try {
    // Hole das aktive Jahr
    const snapshot = await adminDb.collection(KM_JAHRE_COLLECTION)
      .where('status', '==', 'aktiv')
      .limit(1)
      .get();
    
    if (snapshot.empty) {
      return NextResponse.json({ success: false, error: 'Kein aktives KM-Jahr vorhanden' }, { status: 404 });
    }
    const aktivesJahr = snapshot.docs[0];
    return NextResponse.json({
      success: true,
      data: {
        id: aktivesJahr.id,
        ...aktivesJahr.data()
      }
    });

  } catch (error) {
    logError('Fehler beim Laden des aktuellen Jahres:', error);
    return NextResponse.json({ success: false, error: 'Aktuelles KM-Jahr konnte nicht geladen werden' }, { status: 500 });
  }
}
