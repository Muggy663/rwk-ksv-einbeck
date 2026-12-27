// src/app/api/datei-ablage/route.ts
// Legt eine in der Android-App erzeugte Datei für kurze Zeit ab und liefert einen Download-Link.
// Hintergrund und Grenzen: src/lib/datei-ablage/gemeinsam.ts
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiAuth } from '@/lib/auth/api-auth';
import { checkRateLimit, getClientIp, tooManyRequests } from '@/lib/utils/rate-limit';
import { logError } from '@/lib/utils/secure-logger';
import {
  ABLAGE_COLLECTION, ERLAUBTE_TYPEN, GUELTIG_MS, MAX_ANONYM_BYTES, MAX_DATEI_BYTES, TEIL_BYTES,
  grundTyp, raeumeDateiAblageAuf, schluesselHash, sichererDateiname,
} from '@/lib/datei-ablage/gemeinsam';

export const runtime = 'nodejs';

/** Abgelaufene Ablagen (inkl. Teile) entfernen. Fehler sind hier unkritisch. */
async function aufraeumen(): Promise<void> {
  try {
    await raeumeDateiAblageAuf(adminDb, Date.now(), 20);
  } catch (e) {
    logError('Datei-Ablage: Aufräumen fehlgeschlagen', e);
  }
}

export async function POST(request: NextRequest) {
  // Auch ohne Anmeldung (öffentliche Tabellen-PDFs), dann strenger begrenzt
  const user = await verifyApiAuth(request);
  const rl = user
    ? checkRateLimit(`datei-ablage:${user.uid}`, 60, 60 * 60_000)
    : checkRateLimit(`datei-ablage-ip:${getClientIp(request)}`, 20, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfterSec) as NextResponse;

  const typ = grundTyp(request.headers.get('content-type'));
  if (!ERLAUBTE_TYPEN.has(typ)) {
    return NextResponse.json({ success: false, error: 'Dateiart nicht erlaubt.' }, { status: 415 });
  }
  const grenze = user ? MAX_DATEI_BYTES : MAX_ANONYM_BYTES;
  const grenzeText = user ? '4 MB' : '2 MB ohne Anmeldung';
  const laenge = Number(request.headers.get('content-length') || 0);
  if (laenge > grenze) {
    return NextResponse.json({ success: false, error: `Die Datei ist zu groß (höchstens ${grenzeText}).` }, { status: 413 });
  }

  try {
    const daten = Buffer.from(await request.arrayBuffer());
    if (daten.length === 0) return NextResponse.json({ success: false, error: 'Leere Datei.' }, { status: 400 });
    if (daten.length > grenze) {
      return NextResponse.json({ success: false, error: `Die Datei ist zu groß (höchstens ${grenzeText}).` }, { status: 413 });
    }
    let name = '';
    try { name = decodeURIComponent(request.headers.get('x-dateiname') || ''); } catch { name = ''; }

    const schluessel = randomBytes(24).toString('base64url');
    const ref = adminDb.collection(ABLAGE_COLLECTION).doc();
    const teile = Math.ceil(daten.length / TEIL_BYTES);
    const batch = adminDb.batch();
    batch.set(ref, {
      name: sichererDateiname(name),
      typ,
      groesse: daten.length,
      teile,
      schluesselHash: schluesselHash(schluessel),
      uid: user?.uid || null,
      erstellt: Date.now(),
      ablauf: Date.now() + GUELTIG_MS,
    });
    for (let i = 0; i < teile; i++) {
      batch.set(ref.collection('teile').doc(String(i)), { daten: daten.subarray(i * TEIL_BYTES, (i + 1) * TEIL_BYTES) });
    }
    await batch.commit();
    await aufraeumen();

    return NextResponse.json({ success: true, url: `/api/datei-ablage/${ref.id}?k=${schluessel}` });
  } catch (e) {
    logError('Datei-Ablage: Speichern fehlgeschlagen', e);
    return NextResponse.json({ success: false, error: 'Die Datei konnte nicht bereitgestellt werden.' }, { status: 500 });
  }
}
