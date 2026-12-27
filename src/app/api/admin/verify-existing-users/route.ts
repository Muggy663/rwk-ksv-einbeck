import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { verifyApiAuth, istAdminToken } from '@/lib/auth/api-auth';
import { chunk } from '@/lib/utils/shooter-cleanup';

export async function POST(request: NextRequest) {
  try {
    // Nur der Plattform-Admin darf diese Massen-Aktion auslösen.
    const authUser = await verifyApiAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (authUser.email !== 'admin@rwk-einbeck.de' || !istAdminToken(authUser)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const snapshot = await adminDb.collection('user_permissions').get();
    // Standard ist Trockenlauf: geschrieben wird nur mit ?confirm=true.
    const confirm = new URL(request.url).searchParams.get('confirm') === 'true';
    const zuAendern: FirebaseFirestore.DocumentReference[] = [];
    let count = 0;

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      // Nur setzen wenn noch nicht gesetzt
      if (!data.emailVerifiedByAdmin) {
        zuAendern.push(docSnap.ref);
        count++;
      }
    }

    if (!confirm) {
      return NextResponse.json({ success: true, dryRun: true, wouldUpdate: count, message: 'Trockenlauf. Zum Ausführen confirm=true angeben.' });
    }
    // In Blöcken zu 400 schreiben (Firestore-Batch-Limit 500)
    for (const block of chunk(zuAendern, 400)) {
      const batch = adminDb.batch();
      for (const ref of block) {
        batch.update(ref, { emailVerifiedByAdmin: true, emailVerifiedAt: Timestamp.now() });
      }
      await batch.commit();
    }
    return NextResponse.json({ success: true, updated: count });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
