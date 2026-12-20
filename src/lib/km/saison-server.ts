// src/lib/km/saison-server.ts
// Nur serverseitig (Admin SDK): lädt eine KM-Saison. Bei Fehler oder fehlender Saison null,
// damit Prüfungen (pruefeMannschaftenAenderbar) für Sportleiter ablehnen statt zu raten.
import { adminDb } from '@/lib/firebase/admin';
import { logError } from '@/lib/utils/secure-logger';
import type { KmSaison } from './saison';

export async function ladeSaison(saisonId: string | null | undefined): Promise<(KmSaison & { id: string }) | null> {
  if (!saisonId || typeof saisonId !== 'string') return null;
  try {
    const snap = await adminDb.collection('km_saisons').doc(saisonId).get();
    if (!snap.exists) return null;
    return { id: snap.id, ...(snap.data() as KmSaison) };
  } catch (error) {
    logError('Saison konnte nicht geladen werden:', error);
    return null;
  }
}
