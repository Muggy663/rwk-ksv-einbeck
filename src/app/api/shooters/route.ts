// src/app/api/shooters/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { secureLogger } from '@/lib/utils/secure-logger';
import { InputValidator } from '@/lib/utils/input-validator';
import { cleanText } from '@/lib/utils/text-clean';
import { getShooterClubId } from '@/lib/utils/altersklassen';
import { verifyApiAuth } from '@/lib/auth/api-auth';
import { getServerMemberPermissions } from '@/app/api/members/route';
import { isClubAllowed } from '@/lib/permissions/memberPermissions';
import { findDuplicatesToDelete, findImportsToDelete, chunk, type CleanupShooter } from '@/lib/utils/shooter-cleanup';

export async function POST(request: NextRequest) {
  // Authentifizierung erforderlich
  const user = await verifyApiAuth(request);
  if (!user) {
    secureLogger.warn('Unauthorized access attempt to POST /api/shooters', 'shooters-api');
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  // Schützen anlegen dürfen nur Admin, KM-Orga und Sportleiter, Sportleiter nur im eigenen Verein.
  const perms = await getServerMemberPermissions(user.uid, user.email);
  if (!perms.canEdit) {
    secureLogger.warn('Forbidden: POST /api/shooters without edit permission', 'shooters-api');
    return NextResponse.json({ success: false, error: 'Keine Berechtigung, Schützen anzulegen.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const firstName = cleanText(body.firstName, 100);
    const lastName = cleanText(body.lastName, 100);
    const birthYear = parseInt(cleanText(body.birthYear, 10), 10);
    const gender = cleanText(body.gender, 20);
    const mitgliedsnummer = cleanText(body.mitgliedsnummer, 50);
    const clubId = cleanText(body.clubId, 100);

    // Sichere Validierung
    if (!firstName || !lastName || !birthYear || !gender || !clubId) {
      secureLogger.warn('Missing required fields in shooter creation', 'shooters-api');
      return NextResponse.json({
        success: false,
        error: 'Alle Pflichtfelder müssen ausgefüllt werden'
      }, { status: 400 });
    }

    if (!isClubAllowed(perms, clubId)) {
      secureLogger.warn('Forbidden: shooter creation for foreign club', 'shooters-api');
      return NextResponse.json({ success: false, error: 'Du darfst nur Schützen für deinen eigenen Verein anlegen.' }, { status: 403 });
    }

    // Validiere Geburtsjahr
    if (!InputValidator.isValidNumber(birthYear, 1900, new Date().getFullYear())) {
      secureLogger.warn('Invalid birth year in shooter creation', 'shooters-api');
      return NextResponse.json({
        success: false,
        error: 'Ungültiges Geburtsjahr'
      }, { status: 400 });
    }

    // Validiere Geschlecht
    if (!['M', 'W', 'männlich', 'weiblich', 'male', 'female'].includes(gender)) {
      secureLogger.warn('Invalid gender in shooter creation', 'shooters-api');
      return NextResponse.json({
        success: false,
        error: 'Ungültiges Geschlecht'
      }, { status: 400 });
    }

    // Normalisiere gender-Werte
    const normalizedGender = gender === 'M' || gender === 'männlich' ? 'male' : 
                            gender === 'W' || gender === 'weiblich' ? 'female' : gender;

    const shooterData = {
      firstName: firstName.substring(0, 50),
      lastName: lastName.substring(0, 50),
      name: lastName.substring(0, 50), // Für Kompatibilität
      birthYear: birthYear,
      gender: normalizedGender,
      mitgliedsnummer: mitgliedsnummer ? mitgliedsnummer.substring(0, 20) : null,
      clubId: clubId.substring(0, 50),
      isActive: true,
      genderGuessed: false,
      createdAt: FieldValue.serverTimestamp(),
      importedAt: FieldValue.serverTimestamp()
    };

    const docRef = await adminDb.collection('shooters').add(shooterData);

    return NextResponse.json({
      success: true,
      message: 'Schütze erfolgreich angelegt',
      id: docRef.id
    });

  } catch (error) {
    secureLogger.error('Shooter creation failed', error instanceof Error ? error : undefined, 'shooters-api');
    return NextResponse.json({
      success: false,
      error: 'Fehler beim Anlegen des Schützen'
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  // Authentifizierung erforderlich – die Route liefert personenbezogene Daten.
  const user = await verifyApiAuth(request);
  if (!user) {
    secureLogger.warn('Unauthorized access attempt to GET /api/shooters', 'shooters-api');
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }

  // Rechte des Nutzers bestimmen (Admin/KM-Orga sehen alle, sonst nur erlaubte Vereine).
  const perms = await getServerMemberPermissions(user.uid, user.email);

  try {
    const url = new URL(request.url);
    const includeMembers = url.searchParams.get('includeMembers') === 'true';
    const clubId = cleanText(url.searchParams.get('clubId') || '', 100); // Vereins-Filter
    
    let allShooters: any[] = [];
    
    if (includeMembers) {
      // Für KM: Lade nur KM-Schützen
      try {
        const kmSnapshot = await adminDb.collection('km_shooters').get();
        allShooters = kmSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          source: 'km_shooter'
        }));
      } catch (kmError) {
        secureLogger.warn('km_shooters collection not found', 'shooters-api');
      }
    } else {
      // Lade sowohl zentrale Schützen als auch KM-Schützen
      const [shootersSnapshot, kmShootersSnapshot] = await Promise.all([
        adminDb.collection('shooters').get(),
        adminDb.collection('km_shooters').get().catch(() => ({ docs: [] }))
      ]);
      
      let shooters = shootersSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        source: 'central'
      }));
      
      let kmShooters = kmShootersSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        source: 'km_shooter'
      }));
      
      // Kombiniere beide Listen (km_shooters existiert möglicherweise nicht)
      const allShooters_combined = [...shooters, ...kmShooters];
      
      // Filtere nach Verein wenn clubId angegeben
      if (clubId) {
        allShooters = allShooters_combined.filter(shooter => {
          const shooterClubId = getShooterClubId(shooter);
          return shooterClubId === clubId;
        });
      } else {
        allShooters = allShooters_combined;
      }
    }

    // Rollenbasierter PII-Schutz: Wer nicht alle Vereine sehen darf (z.B. Sportleiter),
    // erhält nur Schützen der erlaubten Vereine. Admin/KM-Orga sehen alle.
    if (!perms.canViewAllClubs) {
      allShooters = allShooters.filter((shooter) =>
        isClubAllowed(perms, getShooterClubId(shooter))
      );
    }

    return NextResponse.json({
      success: true,
      data: allShooters
    });

  } catch (error) {
    secureLogger.error('Shooters loading failed', error instanceof Error ? error : undefined, 'shooters-api');
    return NextResponse.json({
      success: false,
      error: 'Fehler beim Laden der Schützen'
    }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  // Nur SuperAdmin darf Schützen-Cleanup durchführen
  const user = await verifyApiAuth(request);
  if (!user) {
    secureLogger.warn('Unauthorized access attempt to DELETE /api/shooters', 'shooters-api');
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }
  // Nur Admin (E-Mail oder SUPER_ADMIN) darf bereinigen.
  const perms = await getServerMemberPermissions(user.uid, user.email);
  if (perms.role !== 'admin') {
    secureLogger.warn(`Forbidden DELETE /api/shooters attempt by ${user.email}`, 'shooters-api');
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  try {
    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    // Standard ist Trockenlauf: gelöscht wird nur mit ausdrücklichem confirm=true.
    const confirm = url.searchParams.get('confirm') === 'true';

    if (action !== 'cleanup-duplicates' && action !== 'cleanup-imports') {
      return NextResponse.json({
        success: false,
        error: 'Ungültiger action Parameter'
      }, { status: 400 });
    }

    const snapshot = await adminDb.collection('shooters').get();
    const shooters = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })) as CleanupShooter[];
    const toDelete = action === 'cleanup-duplicates'
      ? findDuplicatesToDelete(shooters)
      : findImportsToDelete(shooters);

    const list = toDelete.map(s => ({
      id: s.id,
      name: [s.firstName, s.lastName].filter(Boolean).join(' ') || s.name || '',
      birthYear: s.birthYear ?? null,
      clubId: s.clubId ?? null
    }));

    if (!confirm) {
      return NextResponse.json({
        success: true,
        dryRun: true,
        message: `Trockenlauf: ${toDelete.length} Datensätze würden gelöscht (von ${shooters.length}). Zum Löschen confirm=true angeben.`,
        count: toDelete.length,
        candidates: list
      });
    }

    // Firestore-Batches sind auf 500 Operationen begrenzt, daher Blöcke zu 400.
    for (const part of chunk(toDelete, 400)) {
      const batch = adminDb.batch();
      part.forEach(s => batch.delete(adminDb.collection('shooters').doc(s.id)));
      await batch.commit();
    }
    secureLogger.warn(`Shooters cleanup ${action} by ${user.email}: ${toDelete.length} gelöscht`, 'shooters-api');

    return NextResponse.json({
      success: true,
      dryRun: false,
      count: toDelete.length,
      message: action === 'cleanup-duplicates'
        ? `${toDelete.length} Duplikate entfernt`
        : `${toDelete.length} Excel-Importe gelöscht, ${shooters.length - toDelete.length} Schützen erhalten`
    });
  } catch (error) {
    secureLogger.error('Shooters cleanup failed', error instanceof Error ? error : undefined, 'shooters-api');
    return NextResponse.json({
      success: false,
      error: 'Cleanup fehlgeschlagen'
    }, { status: 500 });
  }
}
