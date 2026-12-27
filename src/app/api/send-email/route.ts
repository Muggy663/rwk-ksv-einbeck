import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';
import { secureLogger } from '@/lib/utils/secure-logger';
import { validateEmail } from '@/lib/utils/input-validator';
import { verifyApiAuth, istAdminToken } from '@/lib/auth/api-auth';
import { checkRateLimit, tooManyRequests } from '@/lib/utils/rate-limit';
import { cleanText, escapeHtml, singleLine } from '@/lib/utils/text-clean';
import { validateFileContent } from '@/lib/utils/file-signature';

const MAX_SUBJECT_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 20000;
const MAX_RECIPIENTS_USER = 25;
const MAX_RECIPIENTS_ADMIN = 500;
const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_SIZE = 15 * 1024 * 1024;
const ALLOWED_ATTACHMENT_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'xlsx'];
const REPLY_TO = 'rwk-leiter-ksve@gmx.de';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const databaseId = process.env.FIREBASE_DATABASE_ID || process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || 'restored-main';
const db = getFirestore(app, databaseId);

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

export async function POST(request: NextRequest) {
  try {
    secureLogger.info('Email API called', 'send-email-api');
    
    if (!resend) {
      secureLogger.error('RESEND_API_KEY missing', undefined, 'send-email-api');
      return NextResponse.json({ 
        success: false, 
        message: 'E-Mail-Service nicht konfiguriert. RESEND_API_KEY fehlt.' 
      }, { status: 500 });
    }
    
    // Anmeldung erforderlich (alle bekannten Aufrufer sind angemeldet).
    const user = await verifyApiAuth(request);
    if (!user) {
      return NextResponse.json({ success: false, message: 'Anmeldung erforderlich.' }, { status: 401 });
    }
    const isAdmin = istAdminToken(user);

    // Nicht-Admins: höchstens 20 Sendevorgänge pro Stunde.
    if (!isAdmin) {
      const rl = checkRateLimit(`send-email:${user.uid}`, 20, 60 * 60_000);
      if (!rl.ok) return tooManyRequests(rl.retryAfterSec) as NextResponse;
    }

    const formData = await request.formData();
    const subject = singleLine(formData.get('subject'), MAX_SUBJECT_LENGTH);
    const message = cleanText(formData.get('message'), MAX_MESSAGE_LENGTH, true);
    const recipientsJson = formData.get('recipients');

    if (!subject || !message || typeof recipientsJson !== 'string' || !recipientsJson) {
      secureLogger.warn('Missing required email fields', 'send-email-api');
      return NextResponse.json({ 
        success: false, 
        message: 'Betreff, Nachricht und Empfänger sind erforderlich.' 
      }, { status: 400 });
    }

    // Sichere JSON-Parsing
    let recipients;
    try {
      recipients = JSON.parse(recipientsJson);
    } catch (error) {
      secureLogger.warn('Invalid recipients JSON', 'send-email-api');
      return NextResponse.json({ 
        success: false, 
        message: 'Ungültige Empfänger-Daten.' 
      }, { status: 400 });
    }

    if (!Array.isArray(recipients) || recipients.length === 0) {
      secureLogger.warn('No valid recipients found', 'send-email-api');
      return NextResponse.json({ 
        success: false, 
        message: 'Keine gültigen Empfänger gefunden.' 
      }, { status: 400 });
    }

    // Validiere alle E-Mail-Adressen und entferne Duplikate
    const seen = new Set<string>();
    const validRecipients: Array<{ email: string }> = [];
    for (const r of recipients) {
      const email = cleanText(r?.email, 254).toLowerCase();
      if (!email || !validateEmail(email)) {
        secureLogger.warn('Invalid email address found', 'send-email-api');
        continue;
      }
      if (seen.has(email)) continue;
      seen.add(email);
      validRecipients.push({ email });
    }

    if (validRecipients.length === 0) {
      secureLogger.warn('No valid email addresses', 'send-email-api');
      return NextResponse.json({ 
        success: false, 
        message: 'Keine gültigen E-Mail-Adressen gefunden.' 
      }, { status: 400 });
    }

    // Nicht-Admins (Ergebnis-/Mannschaftsmeldungen) schreiben nur an den RWK-Leiter und an sich selbst.
    // Sonst ließe sich der Mailversand für beliebige Empfänger (Spam) missbrauchen.
    if (!isAdmin) {
      const eigene = (user.email || '').toLowerCase();
      const fremd = validRecipients.filter((r) => r.email !== REPLY_TO && r.email !== eigene);
      if (fremd.length > 0) {
        secureLogger.warn('Non-admin tried to send to foreign recipients', 'send-email-api');
        return NextResponse.json({
          success: false,
          message: 'Du kannst nur an den RWK-Leiter und an dich selbst senden.'
        }, { status: 403 });
      }
    }

    const maxRecipients = isAdmin ? MAX_RECIPIENTS_ADMIN : MAX_RECIPIENTS_USER;
    if (validRecipients.length > maxRecipients) {
      return NextResponse.json({
        success: false,
        message: `Zu viele Empfänger (maximal ${maxRecipients}).`
      }, { status: 400 });
    }

    // Anhänge: nur erlaubte Typen (Endung UND Inhalt), Größe je Datei und gesamt begrenzt.
    const attachments: Array<{ filename: string; content: Buffer }> = [];
    let totalSize = 0;
    for (const [key, value] of formData.entries()) {
      if (key.startsWith('attachment-') && typeof value !== 'string') {
        const file = value as File;
        if (attachments.length >= MAX_ATTACHMENTS) {
          return NextResponse.json({ success: false, message: `Maximal ${MAX_ATTACHMENTS} Anhänge erlaubt.` }, { status: 400 });
        }
        if (file.size > MAX_ATTACHMENT_SIZE) {
          return NextResponse.json({ success: false, message: 'Ein Anhang ist zu groß (max. 5 MB je Datei).' }, { status: 413 });
        }
        totalSize += file.size;
        if (totalSize > MAX_TOTAL_ATTACHMENT_SIZE) {
          return NextResponse.json({ success: false, message: 'Die Anhänge sind zusammen zu groß (max. 15 MB).' }, { status: 413 });
        }
        const buffer = Buffer.from(await file.arrayBuffer());
        const check = validateFileContent(file.name, buffer, ALLOWED_ATTACHMENT_EXTENSIONS);
        if (!check.ok) {
          return NextResponse.json({ success: false, message: `Anhang "${cleanText(file.name, 80)}": ${check.error}` }, { status: 400 });
        }
        attachments.push({
          filename: cleanText(file.name, 120).replace(/[^\w.\- ()äöüÄÖÜß]/g, '_') || 'anhang',
          content: buffer
        });
      }
    }

    let signature = `---
WICHTIGER HINWEIS: 
Bitte antworten Sie NICHT auf diese E-Mail.
Bei Fragen oder Rückmeldungen schreiben Sie an: rwk-leiter-ksve@gmx.de
Mit sportlichen Grüßen
Marcel Bünger
Rundenwettkampfleiter KSVE Einbeck`;

    try {
      const settingsDoc = await getDoc(doc(db, 'admin_settings', 'email_signature'));
      if (settingsDoc.exists()) {
        signature = cleanText(settingsDoc.data().signature, 2000, true) || signature;
      }
    } catch (error) {
      // Use default signature if loading fails
    }

    const emailContent = `${message}

${signature}`.trim();

    const batchSize = 25;
    const results = [];
    const errors = [];
    
    for (let i = 0; i < validRecipients.length; i += batchSize) {
      const batch = validRecipients.slice(i, i + batchSize);

      // Kleine Pause zwischen den Batches, um das Resend-Rate-Limit nicht zu treffen
      // (der erste Batch läuft sofort).
      if (i > 0) {
        await new Promise((r) => setTimeout(r, 600));
      }
      
      try {
        // Einzelempfänger direkt, mehrere per BCC (Adressen bleiben füreinander unsichtbar).
        const addressing = batch.length === 1
          ? { to: [batch[0].email] }
          : { to: [REPLY_TO], bcc: batch.map((r) => r.email) };
        const emailData = {
          from: 'RWK Einbeck <noreply@rwk-einbeck.de>',
          ...addressing,
          subject,
          text: emailContent,
          html: escapeHtml(emailContent).replace(/\r?\n/g, '<br>'),
          replyTo: REPLY_TO,
          attachments: attachments.length > 0 ? attachments : undefined
        };
        
        secureLogger.info('Sending email batch', 'send-email-api');
        
        const result = await resend.emails.send(emailData);
        // Resend wirft bei Ablehnung (z. B. Limit, ungültige Adresse) nicht, sondern liefert `error`
        if (result.error) {
          throw new Error(`Resend: ${result.error.name ?? ''} ${result.error.message ?? ''}`.trim());
        }
        
        secureLogger.info('Email sent successfully', 'send-email-api');
        
        results.push({
          batchNumber: Math.floor(i/batchSize) + 1,
          emailId: result.data?.id,
          recipients: batch.length,
          success: true
        });
        
      } catch (error) {
        secureLogger.error('Email batch failed', error instanceof Error ? error : undefined, 'send-email-api');
        errors.push({
          batchNumber: Math.floor(i/batchSize) + 1,
          recipients: batch.length,
          error: 'E-Mail-Versand fehlgeschlagen'
        });
      }
    }

    const successfulRecipients = results.reduce((sum, batch) => sum + batch.recipients, 0);
    const failedRecipients = errors.reduce((sum, batch) => sum + batch.recipients, 0);
    
    return NextResponse.json({
      success: errors.length === 0,
      message: errors.length === 0 
        ? `E-Mail erfolgreich an ${successfulRecipients} Empfänger gesendet.`
        : `${successfulRecipients} erfolgreich, ${failedRecipients} fehlgeschlagen.`,
      details: {
        totalRecipients: validRecipients.length,
        successful: successfulRecipients,
        failed: failedRecipients,
        batches: results.length,
        errors: errors
      }
    });
    
  } catch (error) {
    secureLogger.error('Email API error', error instanceof Error ? error : undefined, 'send-email-api');
    return NextResponse.json({
      success: false,
      message: 'E-Mail konnte nicht versendet werden. Bitte versuchen Sie es später erneut.'
    }, { status: 500 });
  }
}
