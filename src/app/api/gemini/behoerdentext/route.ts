import { AI_CONFIG } from '@/lib/ai/config';
import { NextRequest, NextResponse } from 'next/server';
import { logError, logDebug, getErrorMessage } from '@/lib/utils/secure-logger';
import { GoogleGenAI } from '@google/genai';
import { verifyApiAuth } from '@/lib/auth/api-auth';
import { checkRateLimit, tooManyRequests } from '@/lib/utils/rate-limit';
import { cleanText } from '@/lib/utils/text-clean';

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function POST(request: NextRequest) {
  let personalData: any;
  let stats: any;

  // Anmeldung erforderlich (Aufrufer: Schießnachweis, nur für angemeldete Nutzer)
  const authUser = await verifyApiAuth(request);
  if (!authUser) {
    return NextResponse.json({ success: false, error: 'Anmeldung erforderlich' }, { status: 401 });
  }
  const rl = checkRateLimit(`gemini-behoerdentext:${authUser.uid}`, 15, 10 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfterSec) as NextResponse;
  try {
    logDebug('🤖 Gemini Behördentext API aufgerufen');
    
    if (!process.env.GEMINI_API_KEY) {
      logError('❌ Gemini API Key fehlt');
      return NextResponse.json({
        success: false,
        error: 'Gemini API Key nicht konfiguriert'
      }, { status: 500 });
    }

    const body = await request.json();
    logDebug('📝 Request Body:', body);
    ({ personalData, stats } = body);
    // Eingaben begrenzen: kurze Texte, Zahlen als Zahlen (keine Anweisungen in den Prompt einschleusen)
    personalData = {
      vorname: cleanText(personalData?.vorname, 50),
      name: cleanText(personalData?.name, 50),
      vereinsname: cleanText(personalData?.vereinsname, 100),
      waffenbesitzkarte: cleanText(personalData?.waffenbesitzkarte, 50),
    };
    const zahl = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    stats = {
      zeitraum: cleanText(stats?.zeitraum, 60),
      totalTrainings: zahl(stats?.totalTrainings),
      totalWettkämpfe: zahl(stats?.totalWettkämpfe),
      totalSchüsse: zahl(stats?.totalSchüsse),
    };
    
    const systemPrompt = `Du bist ein Experte für offizielle Behördenschreiben im Schießsport. 
Erstelle einen professionellen Begleittext für einen Schießnachweis in ICH-FORM.

Der Text soll:
- In der ICH-Form geschrieben sein
- Professionell und behördenfreundlich klingen
- Die Schießtätigkeit als regelmäßig und gesetzeskonform darstellen
- Bezug zum Waffengesetz nehmen
- Höflich und respektvoll formuliert sein
- Korrekte deutsche Präpositionen verwenden ("im" für maskuline Vereine, "in der" für feminine)

WICHTIG: Verwende die korrekten deutschen Präpositionen:
- "im [Vereinsname]" für maskuline Vereine (z.B. "im SC Naensen", "im KSV Einbeck")
- "in der [Vereinsname]" für feminine Vereine (z.B. "in der Einbecker Schützengilde")

Format: Kurzer, prägnanter Text ohne Anrede/Grußformel (wird separat hinzugefügt).`;

    const prompt = `${systemPrompt}

Persönliche Daten:
- Name: ${personalData.vorname} ${personalData.name}
- Verein: ${personalData.vereinsname || 'Schützenverein'}
- WBK-Nr.: ${personalData.waffenbesitzkarte || 'nicht angegeben'}

Statistiken:
- Zeitraum: ${stats.zeitraum}
- Trainingseinheiten: ${stats.totalTrainings}
- Wettkämpfe: ${stats.totalWettkämpfe}
- Gesamtschüsse: ${stats.totalSchüsse}

Erstelle einen kurzen, professionellen Text in ICH-FORM für Behörden.`;

    logDebug('🚀 Sende Anfrage an Gemini...');
    const response = await genAI.models.generateContent({
      model: AI_CONFIG.model,
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    });
    logDebug('✅ Gemini Response erhalten');

    const text = (response.text || '').trim();
    logDebug('📄 Generierter Text:', text.substring(0, 100) + '...');
    
    return NextResponse.json({
      success: true,
      text
    });

  } catch (error) {
    logError('❌ Gemini Behördentext Fehler:', error);
    logError('Error Details:', {
      message: getErrorMessage(error),
      name: error instanceof Error ? error.name : 'unknown'
    });
    
    try {
      // Fallback-Text mit korrekter deutscher Grammatik
      const vereinsname = personalData?.vereinsname || 'meinem Schützenverein';
      let vereinText;
      
      if (personalData?.vereinsname) {
        if (vereinsname.includes('Schützengilde') || vereinsname.includes('Gilde')) {
          vereinText = `in der ${vereinsname}`;
        } else if (vereinsname.startsWith('SC ') || vereinsname.startsWith('KSV ') || vereinsname.includes('Verein')) {
          vereinText = `im ${vereinsname}`;
        } else {
          vereinText = `im ${vereinsname}`; // Default für unbekannte Vereine
        }
      } else {
        vereinText = 'in meinem Schützenverein';
      }
      
      const fallbackText = `hiermit bestätige ich, dass ich ${vereinText} aktiv bin und regelmäßig trainiere. Im dokumentierten Zeitraum ${stats?.zeitraum || 'des letzten Jahres'} habe ich ${stats?.totalTrainings > 0 ? `${stats.totalTrainings} Trainingseinheiten absolviert` : 'regelmäßig trainiert'} und ${stats?.totalWettkämpfe > 0 ? `an ${stats.totalWettkämpfe} Wettkämpfen teilgenommen` : 'an Wettkämpfen teilgenommen'}. Insgesamt habe ich ${stats?.totalSchüsse || 0} Schüsse abgegeben.\n\nDie nachfolgende Aufstellung dokumentiert meine regelmäßige Schießtätigkeit gemäß den Anforderungen des Waffengesetzes.`;
      
      logDebug('🔄 Verwende Fallback-Text');
      return NextResponse.json({
        success: true,
        text: fallbackText,
        fallback: true
      });
    } catch (fallbackError) {
      logError('❌ Auch Fallback fehlgeschlagen:', fallbackError);
      return NextResponse.json({
        success: false,
        error: `Fehler bei Textgenerierung: ${getErrorMessage(error)}`,
        fallbackError: getErrorMessage(fallbackError)
      }, { status: 500 });
    }
  }
}

