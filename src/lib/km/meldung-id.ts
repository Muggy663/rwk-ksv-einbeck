/**
 * Deterministische Dokument-ID einer KM-Meldung. Mit `.create()` verhindert sie,
 * dass parallele POSTs dieselbe Meldung doppelt anlegen.
 * Firestore-IDs dürfen keinen "/" enthalten und nicht leer sein.
 */
export function bildeMeldungDokumentId(schuetzeId: string, disziplinId: string, saisonId: string): string {
  const teile = [schuetzeId, disziplinId, saisonId].map((t) => String(t ?? '').trim().replace(/\//g, '_'));
  if (teile.some((t) => !t)) {
    throw new Error('Schütze, Disziplin und Saison sind für die Meldungs-ID erforderlich');
  }
  return teile.join('__');
}
