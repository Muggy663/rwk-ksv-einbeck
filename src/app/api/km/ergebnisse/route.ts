import { NextRequest, NextResponse } from 'next/server';
import { logError, logDebug } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { requireKMAuth } from '@/lib/auth/api-auth';
import { kmErgebnisseAbgeschaltet } from '@/lib/km/abgeschaltet';

// Abgeschaltet: Eintragen antwortet nur noch mit Status 410 (alte Logik steht in der Git-Historie).
export async function POST() {
  return kmErgebnisseAbgeschaltet();
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireKMAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const { searchParams } = new URL(request.url);
    const saisonId = searchParams.get('saison');
    
    if (!saisonId) {
      return NextResponse.json({ success: false, error: 'Saison fehlt' }, { status: 400 });
    }

    // Hole Saison-Daten
    const saisonDoc = await adminDb.collection('km_saisons').doc(saisonId).get();
    if (!saisonDoc.exists) {
      return NextResponse.json({ success: false, error: 'Saison nicht gefunden' }, { status: 404 });
    }

    const saisonData = saisonDoc.data() as any;
    const saisonJahr = saisonData.jahr;
    if (!saisonJahr) {
      return NextResponse.json({ success: false, error: 'Saison hat kein Jahr' }, { status: 422 });
    }
    
    // Collection-Name basierend auf Saison
    let collectionName;
    if (saisonData.name?.includes('Luftdruckgewehr') || saisonData.name?.includes('Luftdruck')) {
      collectionName = `km_ergebnisse_${saisonJahr}_ld`;
    } else if (saisonData.name?.includes('Kleinkaliber Pistole')) {
      collectionName = `km_ergebnisse_${saisonJahr}_kkp`;
    } else if (saisonData.name?.includes('Kleinkaliber')) {
      collectionName = `km_ergebnisse_${saisonJahr}_kk`;
    } else {
      collectionName = `km_ergebnisse_${saisonJahr}`;
    }

    const snapshot = await adminDb.collection(collectionName).get();
    const ergebnisse = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    logDebug('🔍 Ergebnisse geladen:', { collectionName, anzahl: ergebnisse.length });

    return NextResponse.json({
      success: true,
      data: ergebnisse
    });

  } catch (error) {
    logError('Fehler beim Laden der KM-Ergebnisse:', error);
    return NextResponse.json({ success: false, error: 'Ergebnisse konnten nicht geladen werden' }, { status: 500 });
  }
}