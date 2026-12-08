// Sammel-Mail an den RWK-Leiter nach dem Absenden von KM-Meldungen (eine Mail je Absenden).
import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { adminDb } from '@/lib/firebase/admin';
import { requireKMSchreibzugriff } from '@/lib/auth/api-auth';
import { checkRateLimit, tooManyRequests } from '@/lib/utils/rate-limit';
import { bildeMeldungDokumentId } from '@/lib/km/meldung-id';
import { getShooterClubId } from '@/lib/utils/altersklassen';
import { baueKmMeldungMail, KM_MELDUNG_EMPFAENGER, type KmMeldungMailEintrag } from '@/lib/km/km-meldung-mail';
import { escapeHtml } from '@/lib/utils/text-clean';
import { logError, logInfo } from '@/lib/utils/secure-logger';

const MAX_EINTRAEGE = 200;

function meldungenCollection(jahr: number, disziplinTyp: string): string {
  const k = String(disziplinTyp || '').toLowerCase();
  if (k === 'kk' || k === 'kleinkaliber') return `km_meldungen_${jahr}_kk`;
  if (k === 'kkp' || k === 'kleinkaliberpistole') return `km_meldungen_${jahr}_kkp`;
  if (k === 'ld' || k === 'luftdruck') return `km_meldungen_${jahr}_ld`;
  return `km_meldungen_${jahr}_${k}`;
}

function schuetzenName(s: Record<string, any> | undefined): string {
  if (!s) return 'Unbekannt';
  if (s.firstName && s.lastName) return `${s.firstName} ${s.lastName}`;
  return s.name || 'Unbekannt';
}

export async function POST(request: NextRequest) {
  const auth = await requireKMSchreibzugriff(request);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const rl = checkRateLimit(`km-meldung-mail:${auth.uid}`, 20, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfterSec) as NextResponse;

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    logError('KM-Meldung-Mail: RESEND_API_KEY fehlt');
    return NextResponse.json({ success: false, error: 'E-Mail-Dienst nicht eingerichtet' }, { status: 500 });
  }

  let body: { saisonId?: unknown; eintraege?: unknown };
  try { body = await request.json(); } catch { body = {}; }
  const saisonId = typeof body.saisonId === 'string' ? body.saisonId : '';
  const roh = Array.isArray(body.eintraege) ? body.eintraege : [];
  const gesehen = new Set<string>();
  const paare = roh
    .filter((e): e is { schuetzeId: string; disziplinId: string } =>
      !!e && typeof (e as any).schuetzeId === 'string' && typeof (e as any).disziplinId === 'string')
    .filter(p => { const k = `${p.schuetzeId}__${p.disziplinId}`; if (gesehen.has(k)) return false; gesehen.add(k); return true; })
    .slice(0, MAX_EINTRAEGE);
  if (!saisonId || paare.length === 0) {
    return NextResponse.json({ success: false, error: 'Saison und Meldungen erforderlich' }, { status: 400 });
  }

  try {
    const saisonDoc = await adminDb.collection('km_saisons').doc(saisonId).get();
    if (!saisonDoc.exists) return NextResponse.json({ success: false, error: 'Saison nicht gefunden' }, { status: 400 });
    const saison = saisonDoc.data() as { jahr: number; disziplinTyp: string };
    const coll = adminDb.collection(meldungenCollection(saison.jahr, saison.disziplinTyp));

    // Nur Meldungen, die wirklich gespeichert sind und von diesem Nutzer stammen (KM-Orga: alle)
    const meldungen = (await adminDb.getAll(...paare.map(p => coll.doc(bildeMeldungDokumentId(p.schuetzeId, p.disziplinId, saisonId)))))
      .filter(d => d.exists)
      .map(d => d.data() as Record<string, any>)
      .filter(m => auth.isOrga || (auth.email && m.gemeldeteVon === auth.email));
    if (meldungen.length === 0) {
      return NextResponse.json({ success: true, gesendet: false, grund: 'Keine passenden Meldungen' });
    }

    const schuetzenIds = Array.from(new Set(meldungen.map(m => String(m.schuetzeId))));
    const disziplinIds = Array.from(new Set(meldungen.map(m => String(m.disziplinId))));
    const [schuetzenDocs, disziplinDocs] = await Promise.all([
      adminDb.getAll(...schuetzenIds.map(id => adminDb.collection('shooters').doc(id))),
      adminDb.getAll(...disziplinIds.map(id => adminDb.collection('km_disziplinen').doc(id))),
    ]);
    const schuetzen = new Map(schuetzenDocs.map(d => [d.id, d.exists ? d.data() : undefined]));
    const disziplinen = new Map(disziplinDocs.map(d => [d.id, d.exists ? d.data() : undefined]));
    const vereinIds = Array.from(new Set(Array.from(schuetzen.values()).map(s => (s ? getShooterClubId(s as any) : undefined)).filter((v): v is string => !!v)));
    const vereinDocs = vereinIds.length ? await adminDb.getAll(...vereinIds.map(id => adminDb.collection('clubs').doc(id))) : [];
    const vereine = new Map(vereinDocs.map(d => [d.id, (d.data()?.name as string) || 'Unbekannter Verein']));

    const eintraege: KmMeldungMailEintrag[] = meldungen.map(m => {
      const s = schuetzen.get(String(m.schuetzeId));
      const d = disziplinen.get(String(m.disziplinId));
      const vId = s ? getShooterClubId(s as any) : undefined;
      return {
        schuetzeName: schuetzenName(s),
        vereinName: (vId && vereine.get(vId)) || 'Unbekannter Verein',
        disziplinName: d ? [d.spoNummer, d.name].filter(Boolean).join(' ') : 'Unbekannte Disziplin',
        altersklasse: m.altersklasse ?? null,
        lmTeilnahme: !!m.lmTeilnahme,
        // Gespeichert als { ringe, datum, bemerkung } (ältere Daten evtl. als Zahl)
        vmErgebnis: typeof m.vmErgebnis?.ringe === 'number' ? m.vmErgebnis.ringe : (typeof m.vmErgebnis === 'number' ? m.vmErgebnis : null),
        anmerkung: typeof m.anmerkung === 'string' ? m.anmerkung : '',
      };
    });

    const { betreff, text } = baueKmMeldungMail(eintraege, auth.email || 'Vereinsvertreter', saison.jahr);
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: 'RWK Einbeck <noreply@rwk-einbeck.de>',
      to: [KM_MELDUNG_EMPFAENGER],
      replyTo: KM_MELDUNG_EMPFAENGER,
      subject: betreff,
      text,
      html: escapeHtml(text).replace(/\n/g, '<br>'),
    });
    if (error) {
      logError('KM-Meldung-Mail fehlgeschlagen:', error);
      return NextResponse.json({ success: false, error: 'E-Mail konnte nicht gesendet werden' }, { status: 502 });
    }
    logInfo(`KM-Meldung-Mail gesendet: ${eintraege.length} Meldung(en)`);
    return NextResponse.json({ success: true, gesendet: true, anzahl: eintraege.length });
  } catch (e) {
    logError('KM-Meldung-Mail Fehler:', e);
    return NextResponse.json({ success: false, error: 'E-Mail konnte nicht gesendet werden' }, { status: 500 });
  }
}
