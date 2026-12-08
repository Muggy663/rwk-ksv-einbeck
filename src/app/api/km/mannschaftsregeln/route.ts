import { NextResponse } from 'next/server';
import { logError } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';

export async function GET() {
  try {
    const docRef = adminDb.collection('system_config').doc('mannschaftsregeln');
    const docSnap = await docRef.get();
    
    if (docSnap.exists) {
      return NextResponse.json({ regeln: docSnap.data() });
    } else {
      // Standard-Regeln nur als Antwort liefern (GET schreibt nichts in die Datenbank)
      const defaultRegeln = {
        version: "1.0",
        lastUpdated: new Date().toISOString(),
        mannschaftsgroesse: 3,
        disziplinRegeln: {},
        altersklassenKombinationen: {
          "Senioren 0": ["Senioren 0", "Seniorinnen 0"],
          "Senioren I+II": ["Senioren I m", "Seniorinnen I", "Senioren II m", "Seniorinnen II"],
          "Senioren III+": ["Senioren III m", "Seniorinnen III", "Senioren IV m", "Seniorinnen IV"],
          "Herren/Damen I": ["Herren I", "Damen I"],
          "Jugend": ["Schüler", "Jugend", "Junioren II m", "Juniorinnen II"]
        }
      };
      
      
      return NextResponse.json({ regeln: defaultRegeln });
    }
  } catch (error) {
    logError('Fehler beim Laden der Mannschaftsregeln:', error);
    return NextResponse.json({ error: 'Fehler beim Laden' }, { status: 500 });
  }
}
