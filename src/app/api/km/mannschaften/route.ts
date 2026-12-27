// src/app/api/km/mannschaften/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { requireKMSchreibzugriff, requireKMAuth } from '@/lib/auth/api-auth';
import { ladeSaison } from '@/lib/km/saison-server';
import { KmSaisonFehler, pruefeMannschaftenAenderbar } from '@/lib/km/saison';
import { pruefeSchuetzenListe } from '@/lib/km/mannschaft-pruefung-server';

const KM_MANNSCHAFTEN_COLLECTION = 'km_mannschaften';

export async function GET(request: NextRequest) {
  try {
    // Nur angemeldete Nutzer mit KM-Rolle (enthält Schützen-IDs und Vereinszuordnung)
    const auth = await requireKMAuth(request);
    if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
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
    return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    // Nur Sportleiter und KM-Orga/Admin dürfen Mannschaften anlegen.
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => ({}));
    const { vereinId, disziplinId, wettkampfklassen, schuetzenIds, name, saison, fixiert } = body || {};

    if (!saison || typeof saison !== 'string') {
      return NextResponse.json({ success: false, error: 'Bitte zuerst eine Saison wählen.' }, { status: 400 });
    }
    if (!vereinId || typeof vereinId !== 'string') {
      return NextResponse.json({ success: false, error: 'Bitte zuerst den Verein wählen.' }, { status: 400 });
    }
    if (!disziplinId || typeof disziplinId !== 'string') {
      return NextResponse.json({ success: false, error: 'Bitte eine Disziplin wählen.' }, { status: 400 });
    }
    if (schuetzenIds !== undefined && (!Array.isArray(schuetzenIds) || schuetzenIds.some((x: unknown) => typeof x !== 'string' || !x))) {
      return NextResponse.json({ success: false, error: 'Die Schützenliste ist ungültig.' }, { status: 400 });
    }
    const neueIds: string[] = schuetzenIds || [];

    // Sportleiter legen Mannschaften nur für den eigenen Verein an (Orga/Admin für jeden).
    if (!auth.isOrga && !auth.clubIds.includes(vereinId)) {
      return NextResponse.json({
        success: false,
        error: 'Mannschaften können nur für den eigenen Verein angelegt werden.'
      }, { status: 403 });
    }

    // Saison laden: Sportleiter nur in einer aktiven Saison bis zum Meldeschluss.
    const saisonDaten = await ladeSaison(saison);
    const erlaubt = pruefeMannschaftenAenderbar(saisonDaten, auth);
    if (!erlaubt.ok) {
      return NextResponse.json({ success: false, error: erlaubt.error }, { status: erlaubt.status });
    }
    if (!saisonDaten) {
      return NextResponse.json({ success: false, error: 'Saison nicht gefunden.' }, { status: 404 });
    }

    const disziplinSnap = await adminDb.collection('km_disziplinen').doc(disziplinId).get();
    if (!disziplinSnap.exists) {
      return NextResponse.json({ success: false, error: 'Diese Disziplin gibt es nicht.' }, { status: 400 });
    }

    const pruefung = await pruefeSchuetzenListe({
      saison: saisonDaten,
      team: { vereinId, disziplinId, schuetzenIds: [] },
      neueIds,
      istOrga: auth.isOrga,
    });
    if (!pruefung.ok) {
      return NextResponse.json({ success: false, error: pruefung.error }, { status: pruefung.status });
    }

    // Von Hand angelegt: mit Schützen automatisch fest, damit das automatische Bilden sie nicht überschreibt.
    const istFest = typeof fixiert === 'boolean' ? fixiert : neueIds.length > 0;
    const mannschaft = {
      vereinId,
      clubId: vereinId,
      disziplinId,
      wettkampfklassen: Array.isArray(wettkampfklassen) ? wettkampfklassen : [],
      schuetzenIds: neueIds,
      name: typeof name === 'string' ? name : '',
      saison,
      fixiert: istFest,
      createdAt: FieldValue.serverTimestamp()
    };

    const docRef = await adminDb.collection(KM_MANNSCHAFTEN_COLLECTION).add(mannschaft);

    return NextResponse.json({
      success: true,
      data: { id: docRef.id, ...mannschaft },
      fixiert: istFest,
      warnungen: pruefung.warnungen
    });
  } catch (error) {
    if (error instanceof KmSaisonFehler) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    logError('Fehler beim Erstellen der Mannschaft:', error);
    return NextResponse.json({
      success: false,
      error: `Fehler: ${getErrorMessage(error)}`
    }, { status: 500 });
  }
}