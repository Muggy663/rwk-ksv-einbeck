import { NextResponse } from 'next/server';
import { logError } from '@/lib/utils/secure-logger';
import { validateEmail } from '@/lib/utils/input-validator';
import { cleanText, escapeHtml, singleLine } from '@/lib/utils/text-clean';
import { checkRateLimit, getClientIp, tooManyRequests } from '@/lib/utils/rate-limit';
import nodemailer from 'nodemailer';

interface SupportTicketData {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export async function POST(request: Request) {
  try {
    // Rate-Limit je IP (öffentliches Support-Formular)
    const rl = checkRateLimit(`support-notification:${getClientIp(request)}`, 5, 10 * 60_000);
    if (!rl.ok) return tooManyRequests(rl.retryAfterSec);

    const data: SupportTicketData = await request.json();

    // Alle Eingaben sanitisieren (verhindert HTML-Injection in E-Mails)
    const name = singleLine(data?.name, 100);
    const email = singleLine(data?.email, 200);
    const subject = singleLine(data?.subject, 200);
    const message = cleanText(data?.message, 5000, true);

    // Pflichtfelder prüfen
    if (!name || !email || !subject || !message) {
      return NextResponse.json(
        { error: 'Alle Felder sind erforderlich' },
        { status: 400 }
      );
    }

    // E-Mail-Adresse validieren
    if (!validateEmail(email)) {
      return NextResponse.json(
        { error: 'Ungültige E-Mail-Adresse' },
        { status: 400 }
      );
    }

    const transporter = nodemailer.createTransport({
      host: 'mail.gmx.com',
      port: 465,
      secure: true,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
    });

    // Eingaben unverändert, HTML wird bei der Ausgabe maskiert
    const mailOptions = {
      from: '"RWK App Einbeck" <rwk-leiter-ksve@gmx.de>',
      to: 'rwk-leiter-ksve@gmx.de',
      subject: `Neues Support-Ticket: ${subject}`,
      html: `
        <h2>Neues Support-Ticket eingegangen</h2>
        <p><strong>Von:</strong> ${escapeHtml(name)} (${escapeHtml(email)})</p>
        <p><strong>Betreff:</strong> ${escapeHtml(subject)}</p>
        <p><strong>Nachricht:</strong></p>
        <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px;">
          ${escapeHtml(message).replace(/\r?\n/g, '<br>')}
        </div>
        <p style="margin-top: 20px;">
          <a href="https://rwk-app-einbeck.vercel.app/admin/support-tickets" style="background-color: #0070f3; color: white; padding: 10px 15px; text-decoration: none; border-radius: 5px;">
            Zum Support-Bereich
          </a>
        </p>
      `,
    };

    await transporter.sendMail(mailOptions);

    return NextResponse.json({ success: true });
  } catch (error) {
    logError('Fehler beim Senden der E-Mail:', error);
    return NextResponse.json(
      { error: 'Fehler beim Senden der E-Mail' },
      { status: 500 }
    );
  }
}
