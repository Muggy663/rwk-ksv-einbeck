// Kleine Hilfe für Rückmeldungen: macht aus einer fehlgeschlagenen Server-Antwort einen lesbaren Grund.
// Verwendung:  const res = await authFetch(...); await pruefeAntwort(res);   // wirft bei !ok einen Error mit lesbarem Text
//              catch (e) { toast(fehler('Nicht gespeichert', grundAus(e), '...')); }
import { grundAus } from '@/lib/ui/rueckmeldung';

/** Lesbarer Grund für eine Antwort mit !ok. Bevorzugt den Text vom Server ({ error } oder { message }). */
export async function antwortGrund(res: Response, ersatz = 'Der Server hat die Anfrage abgelehnt.'): Promise<string> {
  let daten: unknown = null;
  try {
    daten = await res.clone().json();
  } catch {
    daten = null;
  }
  const vomServer = grundAus(daten, '');
  if (vomServer) return vomServer;
  if (res.status === 401) return 'Du bist nicht mehr angemeldet. Bitte melde dich neu an.';
  if (res.status === 403) return 'Dafür hast du keine Berechtigung.';
  if (res.status === 404) return 'Der Eintrag wurde nicht gefunden.';
  if (res.status >= 500) return 'Auf dem Server ist ein Fehler aufgetreten.';
  return ersatz;
}

/** Wirft einen Error mit lesbarem Grund, wenn die Antwort nicht ok ist. Gibt sonst die Antwort zurück. */
export async function pruefeAntwort(res: Response, ersatz?: string): Promise<Response> {
  if (!res.ok) throw new Error(await antwortGrund(res, ersatz));
  return res;
}
