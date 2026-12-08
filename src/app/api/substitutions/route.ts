import { NextRequest, NextResponse } from 'next/server';
import { logError, logWarn } from '@/lib/utils/secure-logger';
import { verifyApiAuth } from '@/lib/auth/api-auth';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { getServerMemberPermissions } from '@/app/api/members/route';
import { isClubAllowed } from '@/lib/permissions/memberPermissions';

export async function POST(request: NextRequest) {
  // Authentifizierung erforderlich – nur eingeloggte Benutzer mit Berechtigung
  const user = await verifyApiAuth(request);
  if (!user) {
    logWarn('Unauthorized access attempt to substitutions', 'substitutions-api');
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  try {
    const { action, substitutionId, teamId } = await request.json();
    if (typeof substitutionId !== 'string' || !substitutionId || typeof teamId !== 'string' || !teamId) {
      return NextResponse.json({ error: 'substitutionId und teamId erforderlich' }, { status: 400 });
    }

    if (action === 'apply_substitution') {
      const substitutionDoc = await adminDb.collection('team_substitutions').doc(substitutionId).get();
      
      if (!substitutionDoc.exists) {
        return NextResponse.json({ error: 'Substitution nicht gefunden' }, { status: 404 });
      }

      const substitution = { id: substitutionDoc.id, ...substitutionDoc.data() } as { id: string; [key: string]: any };

      const teamDoc = await adminDb.collection('rwk_teams').doc(teamId).get();
      
      if (!teamDoc.exists) {
        return NextResponse.json({ error: 'Team nicht gefunden' }, { status: 404 });
      }

      const team = { id: teamDoc.id, ...teamDoc.data() } as { id: string; [key: string]: any };

      // Nur Admin oder Berechtigte (Sportleiter) des Vereins der Mannschaft
      const perms = await getServerMemberPermissions(user.uid, user.email);
      const darf = perms.role === 'admin' || perms.canViewAllClubs || (perms.canEdit && !!team.clubId && isClubAllowed(perms, team.clubId));
      if (!darf) {
        logWarn('Forbidden substitution apply by ' + user.email, 'substitutions-api');
        return NextResponse.json({ error: 'Keine Berechtigung für diesen Verein' }, { status: 403 });
      }
      if (substitution.teamId && substitution.teamId !== teamId) {
        return NextResponse.json({ error: 'Substitution gehört nicht zu dieser Mannschaft' }, { status: 400 });
      }
      // Idempotent: bereits angewendete Substitution nicht erneut ausführen
      if (substitution.appliedAt) {
        return NextResponse.json({ success: true, alreadyApplied: true, message: 'Substitution wurde bereits angewendet.' });
      }

      // RWK-Ordnung §12: Neuer Schütze übernimmt bisherige Ergebnisse
      const originalScoresQuery = adminDb.collection('rwk_scores')
        .where('shooterId', '==', substitution.originalShooterId)
        .where('teamId', '==', teamId)
        .where('competitionYear', '==', substitution.competitionYear)
        .where('durchgang', '<', substitution.fromRound);
      
      const originalScoresSnapshot = await originalScoresQuery.get();
      const batch = adminDb.batch();
      
      // Kopiere Hartmuts Ergebnisse auf Martin (RWK-Regel)
      originalScoresSnapshot.docs.forEach(scoreDoc => {
        const scoreData = scoreDoc.data();
        const newScoreRef = adminDb.collection('rwk_scores').doc(`sub_${substitution.id}_${scoreDoc.id}`);
        batch.set(newScoreRef, {
          ...scoreData,
          shooterId: substitution.replacementShooterId,
          shooterName: substitution.replacementShooterName,
          isSubstitutionCopy: true,
          originalScoreId: scoreDoc.id,
          enteredByUserId: 'admin',
          enteredByUserName: 'Admin (Substitution)',
          entryTimestamp: FieldValue.serverTimestamp()
        });
      });

      // 2. Aktualisiere Team-Schützen-IDs
      const updatedShooterIds = team.shooterIds.map((id: string) => 
        id === substitution.originalShooterId ? substitution.replacementShooterId : id
      );

      batch.update(adminDb.collection('rwk_teams').doc(teamId), {
        shooterIds: updatedShooterIds
      });
      
      // 3. Aktualisiere Schützen teamIds
      const originalShooterRef = adminDb.collection('shooters').doc(substitution.originalShooterId);
      batch.update(originalShooterRef, {
        teamIds: FieldValue.arrayRemove(teamId)
      });
      
      const replacementShooterRef = adminDb.collection('shooters').doc(substitution.replacementShooterId);
      batch.update(replacementShooterRef, {
        teamIds: FieldValue.arrayUnion(teamId)
      });

      batch.update(adminDb.collection('team_substitutions').doc(substitutionId), {
        appliedAt: FieldValue.serverTimestamp(),
        appliedBy: user.uid
      });

      await batch.commit();

      return NextResponse.json({ 
        success: true, 
        message: `Substitution erfolgreich. ${originalScoresSnapshot.size} Ergebnisse übertragen, ab DG${substitution.fromRound} eigene Ergebnisse.`
      });
    }

    return NextResponse.json({ error: 'Unbekannte Aktion' }, { status: 400 });

  } catch (error) {
    logError('Fehler bei Substitution API:', error);
    return NextResponse.json({ 
      error: 'Interner Serverfehler',
      details: error instanceof Error ? error.message : 'Unbekannter Fehler'
    }, { status: 500 });
  }
}
