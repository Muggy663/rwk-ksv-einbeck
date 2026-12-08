import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/utils/secure-logger';
import { getMongoDb } from '@/lib/db/mongodb';
import { ObjectId } from 'mongodb';
import { checkRateLimit, getClientIp, tooManyRequests } from '@/lib/utils/rate-limit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Öffentlich (Zähler für Besucher), daher Rate-Limit je IP und Dokument.
    const { id } = await params;
    const rl = checkRateLimit(`doc-download:${getClientIp(request)}:${id}`, 5, 60_000);
    if (!rl.ok) return tooManyRequests(rl.retryAfterSec) as NextResponse;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Ungültige ID' }, { status: 400 });
    }
    const db = await getMongoDb();
    const collection = db!.collection('documents');
    
    await collection.updateOne(
      { _id: new ObjectId(id) },
      { 
        $inc: { downloadCount: 1 },
        $set: { lastDownload: new Date() }
      }
    );
    
    return NextResponse.json({ success: true });
  } catch (error) {
    logError('Download-Tracking Fehler:', error);
    return NextResponse.json({ error: 'Tracking failed' }, { status: 500 });
  }
}