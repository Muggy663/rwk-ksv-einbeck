import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { logError, logInfo } from '@/lib/utils/secure-logger';
import { requireKMSchreibzugriff, type KMAuthResult } from '@/lib/auth/api-auth';
import {
  moeglicheMeldungenCollections,
  parseMeldungenCollection,
  pruefeMeldungsZugriff,
} from '@/lib/km/meldung-rechte';

/**
 * Sucht die Meldung in allen möglichen Collections (km_meldungen_{Jahr}_{kk|kkp|ld}).
 * Die Liste wird dynamisch gebildet, damit neue Jahre ohne Codeänderung funktionieren.
 */
async function findeMeldung(id: string) {
  for (const col of moeglicheMeldungenCollections()) {
    try {
      const docRef = adminDb.collection(col).doc(id);
      const doc = await docRef.get();
      if (doc.exists) return { col, docRef, data: doc.data() as Record<string, any> };
    } catch {
      // Collection existiert nicht, weiter
    }
  }
  return null;
}

/** Saison einer Meldung: bevorzugt über saisonId, sonst über Jahr und Typ aus dem Collection-Namen. */
async function ladeSaisonZurMeldung(col: string, data: Record<string, any>) {
  try {
    if (typeof data.saisonId === 'string' && data.saisonId) {
      const s = await adminDb.collection('km_saisons').doc(data.saisonId).get();
      if (s.exists) return s.data() as any;
    }
    const info = parseMeldungenCollection(col);
    if (info) {
      const q = await adminDb
        .collection('km_saisons')
        .where('jahr', '==', info.jahr)
        .where('disziplinTyp', '==', info.typ)
        .limit(1)
        .get();
      if (!q.empty) return q.docs[0].data() as any;
    }
  } catch {
    // Saison nicht ermittelbar: dann entfällt nur die Fristprüfung
  }
  return null;
}

/**
 * Darf der Nutzer diese Meldung ändern/löschen? Admin und KM-Orga immer; alle anderen nur
 * für Schützen des eigenen Vereins und nur solange die Saison aktiv und der Meldeschluss offen ist.
 */
async function pruefeZugriffAufMeldung(
  auth: Extract<KMAuthResult, { ok: true }>,
  col: string,
  data: Record<string, any>
): Promise<NextResponse | null> {
  if (auth.isOrga) return null;

  const schuetzeSnap = data.schuetzeId
    ? await adminDb.collection('shooters').doc(String(data.schuetzeId)).get()
    : null;
  const saison = await ladeSaisonZurMeldung(col, data);

  const zugriff = pruefeMeldungsZugriff({
    nutzer: { isOrga: auth.isOrga, clubIds: auth.clubIds },
    schuetze: schuetzeSnap && schuetzeSnap.exists ? schuetzeSnap.data() : null,
    saison,
  });
  if (!zugriff.ok) {
    return NextResponse.json({ success: false, error: zugriff.error }, { status: zugriff.status });
  }
  return null;
}

// PUT /api/km/meldungen/[id] — bestehende Meldung bearbeiten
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
    if (!id) {
      return NextResponse.json({ success: false, error: 'Meldungs-ID fehlt' }, { status: 400 });
    }

    const body = await request.json();
    const { lmTeilnahme, anmerkung, vmErgebnis } = body;

    // Nur definierte Felder übernehmen, damit nichts versehentlich gelöscht wird
    const updateData: Record<string, any> = { updatedAt: new Date() };
    if (lmTeilnahme !== undefined) updateData.lmTeilnahme = !!lmTeilnahme;
    if (anmerkung !== undefined) updateData.anmerkung = anmerkung || '';
    if (vmErgebnis !== undefined) updateData.vmErgebnis = vmErgebnis || null;

    const gefunden = await findeMeldung(id);
    if (!gefunden) {
      return NextResponse.json({ success: false, error: 'Meldung nicht gefunden' }, { status: 404 });
    }

    const abgelehnt = await pruefeZugriffAufMeldung(auth, gefunden.col, gefunden.data);
    if (abgelehnt) return abgelehnt;

    await gefunden.docRef.update(updateData);
    logInfo(`Meldung ${id} in ${gefunden.col} aktualisiert`);
    return NextResponse.json({ success: true, message: 'Meldung aktualisiert' });
  } catch (error) {
    logError('Fehler beim Aktualisieren der Meldung:', error);
    return NextResponse.json({ success: false, error: 'Interner Fehler' }, { status: 500 });
  }
}

// DELETE /api/km/meldungen/[id]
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
      return NextResponse.json({ success: false, error: 'Meldungs-ID fehlt' }, { status: 400 });
    }

    const gefunden = await findeMeldung(id);
    if (!gefunden) {
      return NextResponse.json({ success: false, error: 'Meldung nicht gefunden' }, { status: 404 });
    }

    const abgelehnt = await pruefeZugriffAufMeldung(auth, gefunden.col, gefunden.data);
    if (abgelehnt) return abgelehnt;

    await gefunden.docRef.delete();
    logInfo(`Meldung ${id} aus ${gefunden.col} gelöscht`);
    return NextResponse.json({ success: true, message: 'Meldung gelöscht' });
  } catch (error) {
    logError('Fehler beim Löschen der Meldung:', error);
    return NextResponse.json({ success: false, error: 'Interner Fehler' }, { status: 500 });
  }
}
