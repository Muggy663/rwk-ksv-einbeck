import { AI_CONFIG } from '@/lib/ai/config';
import { NextRequest, NextResponse } from 'next/server';
import { logError, getErrorMessage } from '@/lib/utils/secure-logger';
import { GoogleGenAI } from '@google/genai';
import { verifyApiAuth } from '@/lib/auth/api-auth';
import { checkRateLimit, tooManyRequests } from '@/lib/utils/rate-limit';
import { cleanText } from '@/lib/utils/text-clean';
import { standardBegleittext, kuerzeText, BEGLEITTEXT_MAX } from '@/lib/schiessnachweis/pdf-text';

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

// Textkörper ohne Anrede/Gruß; der Client ergänzt beides und bleibt unter BEGLEITTEXT_MAX
const KOERPER_MAX = BEGLEITTEXT_MAX - 120;

export async function POST(request: NextRequest) {
  // Anmeldung erforderlich (Aufrufer: Schießnachweis, nur für angemeldete Nutzer)
  const authUser = await verifyApiAuth(request);
  if (!authUser) {
    return NextResponse.json({ success: false, error: 'Anmeldung erforderlich' }, { status: 401 });
  }
  const rl = checkRateLimit(`gemini-behoerdentext:${authUser.uid}`, 15, 10 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfterSec) as NextResponse;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Ungültige Anfrage' }, { status: 400 });
  }

  // Eingaben begrenzen. Es werden bewusst nur Name, Verein und Zahlen übernommen.
  // Waffenbesitzkarte, Adresse und Geburtsdatum werden weder gelesen noch weitergegeben.
  const zahl = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : 0);
  const daten = {
    vorname: cleanText(body?.personalData?.vorname, 50),
    name: cleanText(body?.personalData?.name, 50),
    vereinsname: cleanText(body?.personalData?.vereinsname, 100),
    zeitraum: cleanText(body?.stats?.zeitraum, 60),
    schiesstage: zahl(body?.stats?.schiesstage),
    eintraege: zahl(body?.stats?.eintraege),
    trainings: zahl(body?.stats?.totalTrainings),
    wettkaempfe: zahl(body?.stats?.totalWettkämpfe),
    schuesse: zahl(body?.stats?.totalSchüsse),
    disziplinen: (Array.isArray(body?.stats?.disziplinen) ? body.stats.disziplinen : [])
      .slice(0, 10)
      .map((d: unknown) => cleanText(d, 60))
      .filter(Boolean) as string[],
  };

  const fallback = () =>
    NextResponse.json({ success: true, text: standardBegleittext(daten), fallback: true });

  try {
    if (!process.env.GEMINI_API_KEY) {
      logError('Gemini API Key fehlt');
      return fallback();
    }

    const prompt = `Du schreibst den Textkörper eines kurzen Begleitschreibens zu einem Schießnachweis, in ICH-FORM, sachlich und höflich.

Regeln:
- Verwende ausschließlich die unten genannten Angaben. Erfinde nichts (keine Daten, Zahlen, Orte, Waffen, Funktionen).
- Nenne den Zeitraum und die Zahl der Schießtage. Nenne Einträge und Schüsse nur, wenn sie unten stehen.
- Behaupte nichts über Regelmäßigkeit, Rechtmäßigkeit oder Gesetzeskonformität und nimm nicht auf Rechtsvorschriften Bezug.
- Nenne keine Waffenbesitzkarte und keine Adresse.
- Keine Anrede und keine Grußformel, kein Markdown, keine Aufzählung.
- Maximal 3 Sätze und höchstens ${KOERPER_MAX - 100} Zeichen.
- Verein nur nennen, wenn angegeben, mit korrekter Präposition ("im KSV Einbeck", "in der Einbecker Schützengilde").

Angaben:
- Name: ${daten.vorname} ${daten.name}
- Verein: ${daten.vereinsname || 'nicht angegeben'}
- Zeitraum: ${daten.zeitraum}
- Schießtage: ${daten.schiesstage}
- Einträge: ${daten.eintraege} (davon Training: ${daten.trainings}, Wettkampf: ${daten.wettkaempfe})
- Schüsse insgesamt: ${daten.schuesse}${daten.disziplinen.length ? `\n- Disziplinen: ${daten.disziplinen.join(', ')}` : ''}`;

    const response = await genAI.models.generateContent({
      model: AI_CONFIG.model,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
    });

    const text = kuerzeText((response.text || '').replace(/\*\*/g, '').trim(), KOERPER_MAX);
    if (!text) return fallback();

    return NextResponse.json({ success: true, text });
  } catch (error) {
    logError('Gemini Behördentext Fehler:', getErrorMessage(error));
    return fallback();
  }
}
