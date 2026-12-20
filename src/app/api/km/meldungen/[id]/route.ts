import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { logError, logInfo } from '@/lib/utils/secure-logger';
import { requireKMSchreibzugriff, type KMAuthResult } from '@/lib/auth/api-auth';
import {
  moeglicheMeldungenCollections,
  parseMeldungenCollection,
  pruefeMeldungsZugriff,
} from '@/lib/km/meldung-rechte';
import { meldungenCollectionFuerSaison, pruefeMannschaftenAenderbar, type KmSaison } from '@/lib/km/saison';
import { berechneMeldungsKlasse, klasseZumSpeichern } from '@/lib/km/altersklasse-berechnen';
import { normalisiereVmErgebnis, groessteSchusszahl } from '@/lib/km/vm-normalisieren';
import type { KmAltersklasse } from '@/lib/utils/altersklassen';

const MAX_TEXT = 500;
const SAISON_NICHT_PRUEFBAR = 'Die Saison konnte nicht geprüft werden. Bitte später erneut versuchen.';

type GefundeneMeldung = {
  col: string;
  docRef: FirebaseFirestore.DocumentReference;
  data: Record<string, any>;
};

/**
 * Sucht die Meldung. Die Collections werden aus den Saison-Dokumenten (km_saisons) gebildet,
 * damit neue Saisons ohne Codeänderung funktionieren. Nur wenn das nichts findet, dient die
 * allgemeine Jahresliste als Rückfall (z. B. bei Meldungen ohne passendes Saison-Dokument).
 */
async function findeMeldung(id: string): Promise<GefundeneMeldung | null> {
  const versucht = new Set<string>();
  const suche = async (col: string): Promise<GefundeneMeldung | null> => {
    if (versucht.has(col)) return null;
    versucht.add(col);
    try {
      const docRef = adminDb.collection(col).doc(id);
      const doc = await docRef.get();
      if (doc.exists) return { col, docRef, data: doc.data() as Record<string, any> };
    } catch {
      // Collection nicht lesbar, weiter
    }
    return null;
  };

  try {
    const saisons = await adminDb.collection('km_saisons').get();
    for (const s of saisons.docs) {
      const col = meldungenCollectionFuerSaison(s.data() as KmSaison);
      if (!col) continue;
      const treffer = await suche(col);
      if (treffer) return treffer;
    }
  } catch (error) {
    logError('Saisons für die Meldungssuche konnten nicht geladen werden:', error);
  }

  for (const col of moeglicheMeldungenCollections()) {
    const treffer = await suche(col);
    if (treffer) return treffer;
  }
  return null;
}

/** Saison einer Meldung: bevorzugt über saisonId, sonst über Jahr und Typ aus dem Collection-Namen. */
async function ladeSaisonZurMeldung(col: string, data: Record<string, any>): Promise<(KmSaison & { id: string }) | null> {
  try {
    if (typeof data.saisonId === 'string' && data.saisonId) {
      const s = await adminDb.collection('km_saisons').doc(data.saisonId).get();
      if (s.exists) return { id: s.id, ...(s.data() as KmSaison) };
    }
    const info = parseMeldungenCollection(col);
    if (info) {
      const q = await adminDb
        .collection('km_saisons')
        .where('jahr', '==', info.jahr)
        .where('disziplinTyp', '==', info.typ)
        .limit(1)
        .get();
      if (!q.empty) return { id: q.docs[0].id, ...(q.docs[0].data() as KmSaison) };
    }
  } catch (error) {
    logError('Saison zur Meldung konnte nicht geladen werden:', error);
  }
  return null;
}

/**
 * Darf der Nutzer diese Meldung ändern/löschen? Admin und KM-Orga immer; alle anderen nur
 * für Schützen des eigenen Vereins und nur solange die Saison aktiv und der Meldeschluss offen ist.
 * Lässt sich die Saison nicht laden, wird für Nicht-Orga abgelehnt (die Fristprüfung entfällt nie).
 */
async function pruefeZugriffAufMeldung(
  auth: Extract<KMAuthResult, { ok: true }>,
  col: string,
  data: Record<string, any>,
  neueDisziplin?: { spoNummer?: string } | null
): Promise<{ fehler: NextResponse | null; saison: (KmSaison & { id: string }) | null }> {
  const saison = await ladeSaisonZurMeldung(col, data);
  if (auth.isOrga) return { fehler: null, saison };
  if (!saison) {
    return {
      fehler: NextResponse.json({ success: false, error: SAISON_NICHT_PRUEFBAR }, { status: 403 }),
      saison: null,
    };
  }
  const schuetzeSnap = data.schuetzeId ? await adminDb.collection('shooters').doc(String(data.schuetzeId)).get() : null;
  const zugriff = pruefeMeldungsZugriff({
    nutzer: { isOrga: auth.isOrga, clubIds: auth.clubIds },
    schuetze: schuetzeSnap && schuetzeSnap.exists ? schuetzeSnap.data() : null,
    saison,
    disziplin: neueDisziplin ?? null,
  });
  if (!zugriff.ok) {
    return { fehler: NextResponse.json({ success: false, error: zugriff.error }, { status: zugriff.status }), saison };
  }
  return { fehler: null, saison };
}

async function ladeSchuetzenName(schuetzeId: unknown): Promise<string> {
  if (typeof schuetzeId !== 'string' || !schuetzeId) return 'Der Schütze';
  try {
    for (const col of ['shooters', 'km_shooters']) {
      const snap = await adminDb.collection(col).doc(schuetzeId).get();
      if (snap.exists) {
        const s = snap.data() as any;
        const name = [s.firstName, s.lastName].filter((x) => typeof x === 'string' && x.trim()).join(' ').trim();
        return name || (typeof s.name === 'string' && s.name.trim()) || 'Der Schütze';
      }
    }
  } catch (error) {
    logError('Schützenname konnte nicht geladen werden:', error);
  }
  return 'Der Schütze';
}

/** Mannschaften derselben Saison und Disziplin, in denen der Schütze steht. */
async function ladeMannschaftenDesSchuetzen(saisonId: unknown, disziplinId: unknown, schuetzeId: unknown) {
  if (typeof saisonId !== 'string' || !saisonId) return [];
  if (typeof disziplinId !== 'string' || !disziplinId) return [];
  if (typeof schuetzeId !== 'string' || !schuetzeId) return [];
  // Nur ein Filter in der Datenbank (braucht keinen zusammengesetzten Index), der Rest im Speicher.
  const snap = await adminDb.collection('km_mannschaften').where('schuetzenIds', 'array-contains', schuetzeId).get();
  return snap.docs
    .filter((d) => {
      const t = d.data() as any;
      return t.saison === saisonId && t.disziplinId === disziplinId;
    })
    .map((d) => {
      const t = d.data() as any;
      return { ref: d.ref, id: d.id, name: String(t.name || 'Mannschaft'), vereinId: String(t.vereinId || t.clubId || '') };
    });
}

function inMannschaftAntwort(schuetzeName: string, teams: Array<{ id: string; name: string }>) {
  const teamText =
    teams.length === 1
      ? `in der Mannschaft "${teams[0].name}"`
      : `in den Mannschaften ${teams.map((t) => `"${t.name}"`).join(', ')}`;
  const folge = 'Wenn du die Meldung löschst, musst du die Person auch aus der Mannschaft entfernen.';
  return NextResponse.json(
    {
      success: false,
      code: 'IN_MANNSCHAFT',
      teams: teams.map((t) => ({ id: t.id, name: t.name })),
      error: `${schuetzeName} steht noch ${teamText}. ${folge}`,
    },
    { status: 409 }
  );
}

function alsText(wert: unknown): string {
  return (typeof wert === 'string' ? wert : '').slice(0, MAX_TEXT);
}

// PUT /api/km/meldungen/[id] — bestehende Meldung bearbeiten (Disziplin ändert sich dabei nie)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Meldungs-ID fehlt' }, { status: 400 });
    }
    const body = await request.json();
    const { lmTeilnahme, anmerkung, bemerkung, vmErgebnis, disziplinId: neueDisziplinId } = body ?? {};
    const gefunden = await findeMeldung(id);
    if (!gefunden) {
      return NextResponse.json({ success: false, error: 'Meldung nicht gefunden' }, { status: 404 });
    }
    const disziplinId = String(gefunden.data.disziplinId || '');
    // Die Disziplin steckt in der Kennung der Meldung: Ändern würde Doppelmeldungen vortäuschen.
    if (typeof neueDisziplinId === 'string' && neueDisziplinId !== '' && neueDisziplinId !== disziplinId) {
      return NextResponse.json(
        { success: false, error: 'Die Disziplin einer Meldung lässt sich nicht ändern. Bitte die Meldung löschen und neu melden.' },
        { status: 400 }
      );
    }
    // Disziplin laden (für Altersklasse und VM-Obergrenze)
    const disziplinSnap = disziplinId ? await adminDb.collection('km_disziplinen').doc(disziplinId).get() : null;
    const disziplin = disziplinSnap && disziplinSnap.exists ? (disziplinSnap.data() as any) : null;
    const { fehler: abgelehnt, saison } = await pruefeZugriffAufMeldung(auth, gefunden.col, gefunden.data);
    if (abgelehnt) return abgelehnt;
    // Nur definierte Felder übernehmen, damit nichts versehentlich gelöscht wird
    const updateData: Record<string, any> = { updatedAt: new Date() };
    if (lmTeilnahme !== undefined) updateData.lmTeilnahme = !!lmTeilnahme;
    if (anmerkung !== undefined) updateData.anmerkung = alsText(anmerkung);
    if (bemerkung !== undefined) updateData.bemerkung = alsText(bemerkung);
    if (vmErgebnis !== undefined) {
      const vm = normalisiereVmErgebnis(vmErgebnis, groessteSchusszahl(disziplin));
      if (!vm.ok) {
        return NextResponse.json({ success: false, error: vm.error }, { status: 400 });
      }
      updateData.vmErgebnis = vm.wert;
    }
    // Altersklasse bei jedem PUT neu berechnen (wie beim Anlegen). Lässt sich keine bestimmen, bleibt die gespeicherte.
    try {
      const [schuetzeSnap, klassenSnap] = await Promise.all([
        gefunden.data.schuetzeId ? adminDb.collection('shooters').doc(String(gefunden.data.schuetzeId)).get() : null,
        adminDb.collection('km_altersklassen').get(),
      ]);
      const schuetze = schuetzeSnap && schuetzeSnap.exists ? (schuetzeSnap.data() as any) : null;
      const berechnet = berechneMeldungsKlasse({
        schuetze,
        disziplin,
        saisonJahr: saison?.jahr ?? gefunden.data.jahr ?? parseMeldungenCollection(gefunden.col)?.jahr,
        altersklassen: klassenSnap.docs.map((d) => d.data()) as KmAltersklasse[],
      });
      const klasse = klasseZumSpeichern(berechnet, gefunden.data.altersklasse);
      if (klasse) updateData.altersklasse = klasse;
    } catch (error) {
      logError('Altersklasse konnte beim Ändern nicht berechnet werden, die gespeicherte bleibt:', error);
    }
    await gefunden.docRef.update(updateData);
    logInfo(`Meldung ${id} in ${gefunden.col} aktualisiert`);
    return NextResponse.json({ success: true, message: 'Meldung aktualisiert' });
  } catch (error) {
    logError('Fehler beim Aktualisieren der Meldung:', error);
    return NextResponse.json({ success: false, error: 'Interner Fehler' }, { status: 500 });
  }
}
// DELETE /api/km/meldungen/[id]
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireKMSchreibzugriff(request);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Meldungs-ID fehlt' }, { status: 400 });
    }
    const ausMannschaftEntfernen = request.nextUrl.searchParams.get('ausMannschaftEntfernen') === '1';
    const gefunden = await findeMeldung(id);
    if (!gefunden) {
      return NextResponse.json({ success: false, error: 'Meldung nicht gefunden' }, { status: 404 });
    }
    const { fehler: abgelehnt, saison } = await pruefeZugriffAufMeldung(auth, gefunden.col, gefunden.data);
    if (abgelehnt) return abgelehnt;

    // Auch ältere Meldungen ohne saisonId finden ihre Mannschaften (Saison über die Collection bestimmt)
    const saisonId = (typeof gefunden.data.saisonId === 'string' && gefunden.data.saisonId) || saison?.id;
    const teams = await ladeMannschaftenDesSchuetzen(saisonId, gefunden.data.disziplinId, gefunden.data.schuetzeId);
    if (teams.length > 0) {
      // Sportleiter dürfen nur Mannschaften des eigenen Vereins ändern
      if (!auth.isOrga && teams.some((t) => !auth.clubIds.includes(t.vereinId))) {
        return NextResponse.json(
          { success: false, error: 'Dieser Schütze steht in einer Mannschaft eines anderen Vereins. Bitte wende dich an die KM-Orga.' },
          { status: 403 }
        );
      }
      if (!ausMannschaftEntfernen) {
        const name = await ladeSchuetzenName(gefunden.data.schuetzeId);
        return inMannschaftAntwort(name, teams);
      }
      // Mannschaftsänderung als Folge des Löschens: nur erlaubt, wenn auch das Löschen erlaubt ist
      // (Sportleiter: aktive Saison, Meldeschluss offen; Admin/KM-Orga immer).
      const erlaubt = pruefeMannschaftenAenderbar(saison, { isOrga: auth.isOrga });
      if (!erlaubt.ok) {
        return NextResponse.json({ success: false, error: erlaubt.error }, { status: erlaubt.status });
      }
      const batch = adminDb.batch();
      batch.delete(gefunden.docRef);
      for (const t of teams) {
        batch.update(t.ref, { schuetzenIds: FieldValue.arrayRemove(String(gefunden.data.schuetzeId)), updatedAt: new Date() });
      }
      await batch.commit();
      logInfo(`Meldung ${id} aus ${gefunden.col} gelöscht, Schütze aus ${teams.length} Mannschaft(en) entfernt`);
      return NextResponse.json({ success: true, message: 'Meldung gelöscht und aus der Mannschaft entfernt' });
    }

    await gefunden.docRef.delete();
    logInfo(`Meldung ${id} aus ${gefunden.col} gelöscht`);
    return NextResponse.json({ success: true, message: 'Meldung gelöscht' });
  } catch (error) {
    logError('Fehler beim Löschen der Meldung:', error);
    return NextResponse.json({ success: false, error: 'Interner Fehler' }, { status: 500 });
  }
}
