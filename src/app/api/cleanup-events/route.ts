import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { logError, logInfo } from '@/lib/utils/secure-logger';
import { requireAdmin } from '@/lib/auth/api-auth';

export async function GET(request: NextRequest) {
  try {
    // Nur Admins: Die Route löscht Termine. Andere Nutzer (auch neu registrierte Konten) dürfen sie nicht auslösen.
    // Das tägliche Aufräumen übernimmt zusätzlich die Cloud Function cleanupEvents.
    const auth = await requireAdmin(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);

    const snapshot = await adminDb.collection('events')
      .where('date', '<', cutoff)
      .get();

    if (snapshot.empty) {
      return NextResponse.json({ deleted: 0 });
    }

    const batch = adminDb.batch();
    snapshot.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();

    logInfo(`Auto-Cleanup: ${snapshot.size} abgelaufene Termine gelöscht`, 'cleanup-events');
    return NextResponse.json({ deleted: snapshot.size });
  } catch (error) {
    logError('Fehler beim Cleanup der Termine:', error);
    return NextResponse.json({ error: 'Cleanup fehlgeschlagen' }, { status: 500 });
  }
}
