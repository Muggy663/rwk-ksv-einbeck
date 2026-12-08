import { NextRequest, NextResponse } from 'next/server';
import { logError, logDebug } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getServerMemberPermissions } from '@/app/api/members/route';
import { isClubAllowed } from '@/lib/permissions/memberPermissions';
import { deriveUserClubIds } from '@/lib/clubs/userClubs';
import { getShooterClubId } from '@/lib/utils/altersklassen';

// Erlaubt: Admin, KM-Orga, Sportleiter/Vorstand des Vereins des Schützen sowie
// 'vereinsvertreter' für den eigenen Verein. Ohne user_permissions-Dokument: 403.
// Mit adminOnly nur Admin (z. B. DELETE).
async function validateUserPermissions(
  request: NextRequest,
  shooterId: string,
  options: { adminOnly?: boolean } = {}
) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Keine gültige Authentifizierung');
  }

  const token = authHeader.split('Bearer ')[1];
  let decodedToken;
  try {
    decodedToken = await getAuth().verifyIdToken(token);
  } catch {
    throw new Error('Keine gültige Authentifizierung');
  }

  const perms = await getServerMemberPermissions(decodedToken.uid, decodedToken.email);
  const isAdmin = perms.role === 'admin';

  if (options.adminOnly) {
    if (!isAdmin) throw new Error('Keine Berechtigung: nur für Administratoren');
    return { decodedToken, canEditClub: (_clubId: string | null | undefined) => true };
  }

  // Vereinsvertreter (Legacy-Rolle) darf nur den eigenen Verein ändern.
  const permSnap = await adminDb.collection('user_permissions').doc(decodedToken.uid).get();
  if (!permSnap.exists && !isAdmin && perms.role !== 'km_orga') {
    throw new Error('Keine Berechtigung: kein Rechte-Eintrag vorhanden');
  }
  const vertreterClubIds: string[] =
    permSnap.exists && permSnap.data()?.role === 'vereinsvertreter'
      ? deriveUserClubIds(permSnap.data() as any)
      : [];

  const canEditClub = (clubId: string | null | undefined): boolean => {
    if (perms.canViewAllClubs) return true;
    if (!clubId) return false;
    if (perms.canEdit && isClubAllowed(perms, clubId)) return true;
    return vertreterClubIds.includes(clubId);
  };

  const shooterSnap = await adminDb.collection('shooters').doc(shooterId).get();
  if (!shooterSnap.exists) {
    throw new Error('Nicht gefunden: Schütze existiert nicht');
  }
  if (!canEditClub(getShooterClubId(shooterSnap.data()))) {
    throw new Error('Keine Berechtigung für den Verein dieses Schützen');
  }

  logDebug('Permission granted for:', decodedToken.email);
  return { decodedToken, canEditClub };
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return PATCH(request, { params });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    // Validierung
    if (!id || id.trim() === '') {
      return NextResponse.json({
        success: false,
        error: 'Ungültige Schützen-ID'
      }, { status: 400 });
    }

    const { canEditClub } = await validateUserPermissions(request, id);

    const body = await request.json();
    const { firstName, lastName, birthYear, gender, mitgliedsnummer, clubId, kmClubId } = body;

    const updateData: any = {};
    if (firstName !== undefined) updateData.firstName = firstName;
    if (lastName !== undefined) updateData.lastName = lastName;
    if (birthYear !== undefined) updateData.birthYear = birthYear;
    if (gender !== undefined) updateData.gender = gender;
    if (mitgliedsnummer !== undefined) updateData.mitgliedsnummer = mitgliedsnummer;
    // Vereinszuordnung nur noch über clubId (kmClubId als Legacy-Fallback im Request).
    const clubIdValue = clubId ?? kmClubId;
    if (clubIdValue !== undefined) {
      // Ziel-Verein muss ebenfalls im eigenen Bereich liegen.
      if (typeof clubIdValue !== 'string' || !canEditClub(clubIdValue)) {
        throw new Error('Keine Berechtigung für den Ziel-Verein');
      }
      updateData.clubId = clubIdValue;
    }
    
    updateData.updatedAt = FieldValue.serverTimestamp();

    await adminDb.collection('shooters').doc(id).update(updateData);

    return NextResponse.json({
      success: true,
      message: 'Schütze aktualisiert'
    });

  } catch (error: any) {
    logError('Fehler beim Aktualisieren:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Aktualisierung fehlgeschlagen'
    }, {
      status: error.message?.includes('Authentifizierung') ? 401
        : error.message?.includes('Berechtigung') ? 403
        : error.message?.startsWith('Nicht gefunden') ? 404
        : 500
    });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Keine ID' }, { status: 400 });
    }

    // Echte Auth: Token verifizieren + Berechtigung prüfen (wie bei PATCH).
    // Löschen nur Admin.
    await validateUserPermissions(request, id, { adminOnly: true });

    await adminDb.collection('shooters').doc(id).delete();

    return NextResponse.json({
      success: true,
      message: 'Schütze gelöscht'
    });

  } catch (error: any) {
    logError('DELETE Error:', error);
    const isAuth = error.message?.includes('Authentifizierung');
    const isPerm = error.message?.includes('Berechtigung');
    return NextResponse.json({
      success: false,
      error: isAuth || isPerm ? error.message : 'Fehler beim Löschen'
    }, { status: isAuth ? 401 : isPerm ? 403 : 500 });
  }
}