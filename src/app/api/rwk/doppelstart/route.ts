// src/app/api/rwk/doppelstart/route.ts
// GET ?clubId=...&jahr=2027 -> Für jeden Schützen des Vereins: Mannschaften anderer Vereine im selben
// RWK-Jahr, in denen dieselbe Person steht (Doppelmitglied). Grundlage für die Doppelstart-Warnung
// (RWK-Ordnung §7). Läuft auf dem Server, weil Schützen anderer Vereine im Browser nicht gelesen werden sollen.
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiAuth } from '@/lib/auth/api-auth';
import { logError } from '@/lib/utils/secure-logger';
import { findeDoppelstarts, type DoppelstartMannschaft, type DoppelstartSchuetze } from '@/lib/rwk/doppelstart';

export async function GET(request: NextRequest) {
  const user = await verifyApiAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Anmeldung erforderlich.' }, { status: 401 });

  const clubId = request.nextUrl.searchParams.get('clubId') || '';
  const jahr = Number(request.nextUrl.searchParams.get('jahr'));
  if (!/^[\w-]{5,40}$/.test(clubId) || !Number.isInteger(jahr) || jahr < 2000 || jahr > 2100) {
    return NextResponse.json({ success: false, error: 'Verein oder Jahr fehlt.' }, { status: 400 });
  }

  try {
    const [eigeneSnap, teamsSnap, ligenSnap, clubsSnap] = await Promise.all([
      adminDb.collection('shooters').where('clubId', '==', clubId).get(),
      adminDb.collection('rwk_teams').where('competitionYear', '==', jahr).get(),
      adminDb.collection('rwk_leagues').where('competitionYear', '==', jahr).get(),
      adminDb.collection('clubs').get(),
    ]);
    const ligaTyp = new Map(ligenSnap.docs.map((d) => [d.id, String(d.data().type || '')]));
    const vereinsname = new Map(clubsSnap.docs.map((d) => [d.id, String(d.data().name || '').replace(/\s+/g, ' ').trim()]));

    const fremdeTeams: DoppelstartMannschaft[] = teamsSnap.docs
      .map((d) => {
        const t = d.data() as any;
        return {
          id: d.id,
          name: String(t.name || '').replace(/\s+/g, ' ').trim(),
          clubId: t.clubId,
          leagueType: (t.leagueId && ligaTyp.get(t.leagueId)) || t.leagueType || '',
          shooterIds: Array.isArray(t.shooterIds) ? t.shooterIds : [],
        };
      })
      .filter((t) => t.clubId && t.clubId !== clubId);

    const fremdeIds = [...new Set(fremdeTeams.flatMap((t) => (t.shooterIds || []) as string[]))];
    const fremdeSchuetzen: DoppelstartSchuetze[] = [];
    for (let i = 0; i < fremdeIds.length; i += 300) {
      const refs = fremdeIds.slice(i, i + 300).map((id) => adminDb.collection('shooters').doc(id));
      const docs = refs.length ? await adminDb.getAll(...refs) : [];
      for (const d of docs) if (d.exists) fremdeSchuetzen.push({ id: d.id, ...(d.data() as any) });
    }
    const eigene: DoppelstartSchuetze[] = eigeneSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));

    const treffer = findeDoppelstarts(eigene, fremdeTeams, fremdeSchuetzen, clubId);
    // Nur das Nötigste zurückgeben: Vereinsname, Mannschaft, Disziplin (keine Personendaten des anderen Vereins)
    const daten: Record<string, Array<{ verein: string; mannschaft: string; leagueType: string; sicher: boolean }>> = {};
    for (const [id, liste] of Object.entries(treffer)) {
      daten[id] = liste.map((t) => ({ verein: vereinsname.get(t.clubId) || 'anderer Verein', mannschaft: t.mannschaft, leagueType: t.leagueType, sicher: t.sicher }));
    }
    return NextResponse.json({ success: true, data: daten });
  } catch (error) {
    logError('Doppelstart-Prüfung fehlgeschlagen', error);
    return NextResponse.json({ success: false, error: 'Die Doppelstart-Prüfung ist gerade nicht möglich.' }, { status: 500 });
  }
}
