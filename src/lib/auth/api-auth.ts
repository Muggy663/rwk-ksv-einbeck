import { admin } from '@/lib/firebase/admin';
import { secureLogger } from '@/lib/utils/secure-logger';
import { istKMOrga, istKMSportleiter, kmVereineFuerNutzer } from '@/lib/km/meldung-rechte';

/**
 * Admin = Admin-E-Mail UND die zugehörige Konto-UID. Die E-Mail allein reicht nicht,
 * weil sie nicht bestätigt ist (email_verified=false) und ein neu angelegtes Konto
 * mit derselben Adresse sonst Admin wäre.
 */
const ADMIN_KONTEN: Record<string, string> = {
  'admin@rwk-einbeck.de': 'nr4qSNvqUoZvtD9tUSPhhiQmMWj2',
  'stephanie.buenger@gmx.de': '9Hq5Jjcf1YPjIXUV1eXXoTS1s8D3',
};

export function istAdminToken(user: { uid?: string; email?: string | null } | null | undefined): boolean {
  if (!user?.uid) return false;
  const email = (user.email || '').toLowerCase();
  return ADMIN_KONTEN[email] === user.uid;
}

export async function verifyApiAuth(request: Request, checkRevoked = false) {
  const authHeader = request.headers.get('authorization');
  
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  
  try {
    const token = authHeader.replace('Bearer ', '');
    const decodedToken = await admin.auth().verifyIdToken(token, checkRevoked);
    return decodedToken;
  } catch (error) {
    secureLogger.error('Token verification failed', error instanceof Error ? error : undefined, 'api-auth');
    return null;
  }
}

export async function requireAuth(request: Request) {
  const user = await verifyApiAuth(request);
  if (!user) {
    return new Response(
      JSON.stringify({ error: 'Authentication required' }), 
      { 
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
  return user;
}

export async function requireRole(request: Request, allowedRoles: string[]) {
  const user = await verifyApiAuth(request);
  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }
  
  const userDoc = await admin.firestore()
    .collection('users')
    .doc(user.uid)
    .get();
    
  const userRole = userDoc.data()?.role;
  
  if (!allowedRoles.includes(userRole)) {
    return new Response('Forbidden', { status: 403 });
  }
  
  return user;
}

/**
 * Ergebnis der KM-Zugriffsprüfung.
 * Bei ok=false enthält response die passende NextResponse (401/403).
 */
export type KMAuthResult =
  | { ok: true; uid: string; email: string | null; isOrga: boolean; istSportleiter: boolean; clubIds: string[] }
  | { ok: false; status: number; error: string };

/**
 * Absicherung für KM-Schreib-/Lösch-Routen: verlangt ein gültiges Token und
 * eine KM-relevante Berechtigung (Admin, KM-Orga oder eine Vereinsrolle).
 * Bewusst grob (nicht pro-Verein), aber verhindert anonyme Zugriffe.
 */
export async function requireKMAuth(request: Request): Promise<KMAuthResult> {
  const user = await verifyApiAuth(request);
  if (!user) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }

  // Admin und KM-Orga sind immer erlaubt.
  if (istAdminToken(user)) {
    return { ok: true, uid: user.uid, email: user.email ?? null, isOrga: true, istSportleiter: false, clubIds: [] };
  }

  let isOrga = false;
  let istSportleiter = false;
  let clubIds: string[] = [];

  try {
    const snap = await admin.firestore().collection('user_permissions').doc(user.uid).get();
    const data = snap.exists ? (snap.data() as any) : null;
    // Orga/Admin (ohne Einschränkung) und Vereine des Nutzers – gleiche Ableitung wie in der Oberfläche.
    isOrga = istKMOrga(data);
    istSportleiter = istKMSportleiter(data);
    clubIds = kmVereineFuerNutzer(data);
    const hasKMRelevantRole = !!(
      data && (
        data.platformRole === 'SUPER_ADMIN' ||
        data.role === 'km_organisator' ||
        (typeof data.kvRole === 'string' && data.kvRole.length > 0) ||
        (data.kvRoles && Object.keys(data.kvRoles).length > 0) ||
        (data.clubRoles && Object.keys(data.clubRoles).length > 0) ||
        data.role === 'vereinsvertreter' ||
        data.role === 'mannschaftsfuehrer' ||
        data.role === 'vereinsvorstand'
      )
    );
    // KM-Orga/Admin (z. B. role 'admin'/'superadmin') ist immer berechtigt, auch ohne weitere Rolle
    if (!hasKMRelevantRole && !isOrga) {
      return { ok: false, status: 403, error: 'Keine Berechtigung für den KM-Bereich' };
    }
  } catch {
    return { ok: false, status: 403, error: 'Berechtigung konnte nicht geprüft werden' };
  }

  return { ok: true, uid: user.uid, email: user.email ?? null, isOrga, istSportleiter, clubIds };
}

/**
 * Für alle Routen, die KM-Meldungen oder KM-Mannschaften VERÄNDERN: zusätzlich zur Anmeldung
 * nur Sportleiter und Admin/KM-Orga. Mannschaftsführer und andere Rollen dürfen in der KM
 * nichts ändern (die Oberfläche zeigt ihnen den KM-Bereich ebenfalls nicht).
 */
export async function requireKMSchreibzugriff(request: Request): Promise<KMAuthResult> {
  const auth = await requireKMAuth(request);
  if (!auth.ok) return auth;
  if (!auth.isOrga && !auth.istSportleiter) {
    return { ok: false, status: 403, error: 'Nur Sportleiter und die KM-Orga dürfen Kreismeisterschafts-Meldungen und -Mannschaften ändern.' };
  }
  return auth;
}

/**
 * Für KM-Verwaltungsrouten (Saisons, Disziplinen, Altersklassen, Regeln, Ergebnisse,
 * Startlisten, Importe): nur Admin und KM-Orga. Sportleiter melden und verwalten ihre
 * Mannschaften, ändern aber keine Stammdaten.
 */
export async function requireKMOrga(request: Request): Promise<KMAuthResult> {
  const auth = await requireKMAuth(request);
  if (!auth.ok) return auth;
  if (!auth.isOrga) {
    return { ok: false, status: 403, error: 'Nur für Admin und KM-Orga.' };
  }
  return auth;
}

export type AdminAuthResult =
  | { ok: true; uid: string; email: string }
  | { ok: false; status: number; error: string };

/**
 * Absicherung für Admin-only API-Routen (Nutzerverwaltung, Rechte, Konten).
 * Verlangt ein gültiges Token UND eine Admin-E-Mail. Bewusst streng – diese
 * Routen können Konten/Rechte verändern.
 */
export async function requireAdmin(request: Request): Promise<AdminAuthResult> {
  // Gesperrte/abgemeldete Sitzungen (widerrufene Tokens) werden hier abgelehnt
  const user = await verifyApiAuth(request, true);
  if (!user) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }
  const email = (user.email || '').toLowerCase();
  if (!istAdminToken(user)) {
    return { ok: false, status: 403, error: 'Forbidden – nur für Administratoren' };
  }
  return { ok: true, uid: user.uid, email };
}

/**
 * Optionale Anmeldung für öffentliche Listen (z. B. Dokumente): ohne oder mit ungültigem Token
 * ist der Aufrufer anonym. Admin sieht alles, "berechtigt" (Vereinsvertreter, Mannschaftsführer,
 * Vorstand, KM-Orga, Rollen im Verein/KV) sieht zusätzlich eingeschränkte Einträge.
 */
export async function getOptionalAccess(request: Request): Promise<{
  uid: string | null;
  isAdmin: boolean;
  isAuthorized: boolean;
}> {
  const user = await verifyApiAuth(request);
  if (!user) return { uid: null, isAdmin: false, isAuthorized: false };
  let isAdmin = istAdminToken(user);
  let isAuthorized = isAdmin;
  try {
    const snap = await admin.firestore().collection('user_permissions').doc(user.uid).get();
    const data = snap.exists ? (snap.data() as any) : null;
    if (data) {
      if (data.platformRole === 'SUPER_ADMIN') isAdmin = true;
      if (
        isAdmin ||
        ['vereinsvertreter', 'mannschaftsfuehrer', 'vereinsvorstand', 'km_organisator'].includes(data.role) ||
        (typeof data.kvRole === 'string' && data.kvRole.length > 0) ||
        (data.kvRoles && Object.keys(data.kvRoles).length > 0) ||
        (data.clubRoles && Object.keys(data.clubRoles).length > 0)
      ) {
        isAuthorized = true;
      }
    }
  } catch {
    // Bei Fehler gilt der Aufrufer als nicht berechtigt (Fehler führt nie zu mehr Rechten).
  }
  return { uid: user.uid, isAdmin, isAuthorized };
}
