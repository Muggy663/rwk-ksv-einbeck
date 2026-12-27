// src/app/api/datei-ablage/[id]/route.ts
// Liefert eine kurz abgelegte Datei als Download aus (Link mit geheimem Schlüssel, 15 Minuten gültig).
// Mehrfacher Abruf ist erlaubt: Der Android-Download-Manager lädt die Adresse oft ein zweites Mal.
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { logError } from '@/lib/utils/secure-logger';
import { ABLAGE_COLLECTION, contentDisposition, schluesselPasst } from '@/lib/datei-ablage/gemeinsam';

export const runtime = 'nodejs';

const nichtGefunden = () =>
  new NextResponse('Diese Datei ist nicht mehr verfügbar. Bitte in der App erneut speichern.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const schluessel = request.nextUrl.searchParams.get('k') || '';
    if (!/^[\w-]{10,40}$/.test(id) || !schluessel) return nichtGefunden();

    const ref = adminDb.collection(ABLAGE_COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return nichtGefunden();
    const meta = snap.data() as { name: string; typ: string; teile: number; schluesselHash: string; ablauf: number };
    if (!schluesselPasst(schluessel, meta.schluesselHash) || Date.now() > meta.ablauf) return nichtGefunden();

    const teileSnap = await ref.collection('teile').get();
    const teile = teileSnap.docs
      .sort((a, b) => Number(a.id) - Number(b.id))
      .map((d) => Buffer.from(d.data().daten as Uint8Array));
    if (teile.length !== meta.teile) return nichtGefunden();
    const daten = Buffer.concat(teile);

    return new NextResponse(new Uint8Array(daten), {
      status: 200,
      headers: {
        'Content-Type': meta.typ,
        'Content-Length': String(daten.length),
        'Content-Disposition': contentDisposition(meta.name),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch (e) {
    logError('Datei-Ablage: Abruf fehlgeschlagen', e);
    return nichtGefunden();
  }
}
