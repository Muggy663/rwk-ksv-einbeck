import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';

/**
 * Liefert die Wettkampfklassen (Collection km_wettkampfklassen) lesend über den Server.
 *
 * Hintergrund: Für km_wettkampfklassen gibt es keine Client-Freigabe in den
 * Firestore-Regeln. Ein direkter Zugriff aus dem Browser endete mit
 * "permission-denied". Referenzdaten ohne personenbezogene Inhalte, daher wie
 * die Geschwister-Routen (disziplinen, altersklassen, saisons) ohne Anmeldung lesbar.
 */
export async function GET() {
  try {
    const snapshot = await adminDb.collection('km_wettkampfklassen').get();
    const data = snapshot.docs.map(doc => {
      const d = doc.data();
      return {
        id: doc.id,
        name: d.name,
        geschlecht: d.geschlecht,
        minAlter: d.minAlter,
        maxAlter: d.maxAlter,
        saison: d.saison,
      };
    });
    return NextResponse.json(
      { success: true, data },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error) {
    logError('Fehler beim Laden der Wettkampfklassen:', error);
    return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
  }
}
