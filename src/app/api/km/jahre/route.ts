import { NextRequest, NextResponse } from 'next/server';
import { logError, logInfo, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { requireKMOrga } from '@/lib/auth/api-auth';
import { meldeschlussIstVollstaendig, MELDESCHLUSS_FEHLER } from '@/lib/utils/km-meldeschluss';
import { KmSaisonFehler, meldungenCollectionOderFehler } from '@/lib/km/saison';

const KM_SAISONS_COLLECTION = 'km_saisons';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireKMOrga(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const body = await request.json();
    const { jahr, disziplinTyp, meldeschluss, status, beschreibung } = body;

    if (!jahr || !disziplinTyp || !meldeschluss) {
      return NextResponse.json({
        success: false,
        error: 'Jahr, Disziplin-Typ und Meldeschluss sind erforderlich'
      }, { status: 400 });
    }

    if (!['KK', 'LD', 'KKP'].includes(disziplinTyp)) {
      return NextResponse.json({
        success: false,
        error: 'Disziplin-Typ muss KK, LD oder KKP sein'
      }, { status: 400 });
    }

    if (typeof meldeschluss !== 'string' || !meldeschlussIstVollstaendig(meldeschluss)) {
      return NextResponse.json({ success: false, error: MELDESCHLUSS_FEHLER }, { status: 400 });
    }

    // Collection-Name über die zentrale Hilfe (prüft auch Jahr und Disziplin-Typ)
    let meldungenCollectionName: string;
    try {
      meldungenCollectionName = meldungenCollectionOderFehler({ jahr: parseInt(jahr), disziplinTyp });
    } catch (e) {
      if (e instanceof KmSaisonFehler) {
        return NextResponse.json({ success: false, error: e.message }, { status: e.status });
      }
      throw e;
    }

    // Prüfe ob Saison bereits existiert
    const existingQuery = await adminDb.collection(KM_SAISONS_COLLECTION)
      .where('jahr', '==', parseInt(jahr))
      .where('disziplinTyp', '==', disziplinTyp)
      .get();
    
    if (!existingQuery.empty) {
      return NextResponse.json({
        success: false,
        error: `KM ${jahr} ${disziplinTyp === 'KK' ? 'Kleinkaliber' : disziplinTyp === 'LD' ? 'Luftdruck' : 'Kleinkaliber Pistole'} existiert bereits`
      }, { status: 400 });
    }

    const disziplinName = disziplinTyp === 'KK' ? 'Kleinkaliber' : disziplinTyp === 'LD' ? 'Luftdruck' : 'Kleinkaliber Pistole';
    
    const kmSaison = {
      jahr: parseInt(jahr),
      disziplinTyp,
      name: `KM ${jahr} ${disziplinName}`,
      collectionName: meldungenCollectionName,
      meldeschluss: meldeschluss.trim(),
      status: status || 'vorbereitung',
      beschreibung: beschreibung || '',
      erstelltAm: FieldValue.serverTimestamp(),
      aktualisiertAm: FieldValue.serverTimestamp()
    };

    const docRef = await adminDb.collection(KM_SAISONS_COLLECTION).add(kmSaison);

    logInfo(`Saison ${kmSaison.name} erstellt, Collection: ${meldungenCollectionName}`);

    return NextResponse.json({
      success: true,
      data: { id: docRef.id, ...kmSaison },
      message: `KM-Saison ${kmSaison.name} erfolgreich erstellt`
    });

  } catch (error) {
    logError('Fehler beim Erstellen der KM-Saison:', error);
    return NextResponse.json({
      success: false,
      error: `Fehler: ${getErrorMessage(error)}`
    }, { status: 500 });
  }
}

export async function GET(_request: NextRequest) {
  try {
    const snapshot = await adminDb.collection(KM_SAISONS_COLLECTION)
      .orderBy('jahr', 'desc')
      .orderBy('disziplinTyp', 'asc')
      .get();
    
    const saisons = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    return NextResponse.json({
      success: true,
      data: saisons
    });

  } catch (error) {
    logError('Fehler beim Laden der KM-Saisons:', error);
    return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
  }
}
