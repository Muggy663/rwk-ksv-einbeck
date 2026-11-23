// src/app/api/km/mannschaften/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { requireKMSchreibzugriff } from '@/lib/auth/api-auth';

const KM_MANNSCHAFTEN_COLLECTION = 'km_mannschaften';

export async function GET(request: NextRequest) {
  try {
    const saison = request.nextUrl.searchParams.get('saison');
    
    let query: FirebaseFirestore.Query = adminDb.collection(KM_MANNSCHAFTEN_COLLECTION);
    if (saison) {
      query = query.where('saison', '==', saison);
    }
    
    const snapshot = await query.get();
    const mannschaften = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    return NextResponse.json({
      success: true,
      data: mannschaften
    });

  } catch (error) {
    logError('❌ Fehler beim Laden der Mannschaften:', error);
    return NextResponse.json({
      success: true,
      data: [],
      error: getErrorMessage(error)
    });
  }
}

export async function POST(request: NextRequest) {
  try {
    // Nur Sportleiter und KM-Orga/Admin dürfen Mannschaften anlegen.
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const body = await request.json();
    const { vereinId, disziplinId, wettkampfklassen, schuetzenIds, name, saison } = body;

    // Sportleiter legen Mannschaften nur für den eigenen Verein an (Orga/Admin für jeden).
    if (!auth.isOrga && !auth.clubIds.includes(vereinId)) {
      return NextResponse.json({
        success: false,
        error: 'Mannschaften können nur für den eigenen Verein angelegt werden.'
      }, { status: 403 });
    }

    const mannschaft = {
      vereinId,
      disziplinId,
      wettkampfklassen: wettkampfklassen || [],
      schuetzenIds: schuetzenIds || [],
      name: name || '',
      saison: saison || '2026',
      createdAt: FieldValue.serverTimestamp()
    };

    const docRef = await adminDb.collection(KM_MANNSCHAFTEN_COLLECTION).add(mannschaft);

    return NextResponse.json({
      success: true,
      data: { id: docRef.id, ...mannschaft }
    });

  } catch (error) {
    logError('Fehler beim Erstellen der Mannschaft:', error);
    return NextResponse.json({
      success: false,
      error: `Fehler: ${getErrorMessage(error)}`
    }, { status: 500 });
  }
}
