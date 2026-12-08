/** Verständlicher Text zu einem HTTP-Status, falls die Antwort keinen eigenen Fehlertext enthält. */
export function fehlertextFuerStatus(status: number): string {
  switch (status) {
    case 400: return 'Ungültige Eingabe.';
    case 401: return 'Nicht angemeldet. Bitte neu anmelden.';
    case 403: return 'Keine Berechtigung (z. B. fremder Verein oder Meldeschluss abgelaufen).';
    case 404: return 'Eintrag nicht gefunden (evtl. bereits gelöscht).';
    case 405: return 'Diese Aktion wird vom Server nicht unterstützt.';
    case 409: return 'Eintrag existiert bereits.';
    case 422: return 'Die Daten sind unvollständig oder nicht zulässig.';
    default: return status >= 500 ? 'Serverfehler. Bitte später erneut versuchen.' : `Fehler (Status ${status}).`;
  }
}

/** Liest den Fehlertext aus einer fehlgeschlagenen API-Antwort (error-Feld) oder fällt auf den Statustext zurück. */
export async function fehlertextAusAntwort(res: Response): Promise<string> {
  try {
    const body = await res.clone().json();
    if (body && typeof body.error === 'string' && body.error) return body.error;
  } catch {
    // keine JSON-Antwort
  }
  return fehlertextFuerStatus(res.status);
}
