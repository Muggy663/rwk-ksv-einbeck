import { resendSenden } from '@/lib/email/resend-senden';
import { NextRequest, NextResponse } from 'next/server';
import { escapeHtml } from '@/lib/utils/text-clean';
import { logError } from '@/lib/utils/secure-logger';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiAuth } from '@/lib/auth/api-auth';
import { pruefeRecaptcha } from '@/lib/auth/recaptcha-server';

export async function POST(request: NextRequest) {
  try {
    // Authentifizierung: Nutzer kann NUR sein eigenes Berechtigungs-Dokument anlegen.
    const authUser = await verifyApiAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { displayName, recaptchaToken } = await request.json();
    const uid = authUser.uid;
    const email = authUser.email;

    if (!uid || !email) {
      return NextResponse.json(
        { error: 'UID und E-Mail sind erforderlich' },
        { status: 400 }
      );
    }

    // Bestehendes Dokument NICHT überschreiben (verhindert Rechte-Reset/Manipulation).
    const existing = await adminDb.collection('user_permissions').doc(uid).get();
    if (existing.exists) {
      return NextResponse.json({ success: true, message: 'Bereits vorhanden' });
    }

    // Neue Konten brauchen eine gültige Sicherheitsabfrage (Kästchen). Ohne sie gibt es weder
    // Berechtigungsdokument noch Info-Mail. Bestehende Konten (oben) sind davon nicht betroffen.
    const captcha = await pruefeRecaptcha(recaptchaToken);
    if (!captcha.ok) {
      const text = captcha.grund === 'fehlt'
        ? 'Bitte bestätige die Sicherheitsabfrage („Ich bin kein Roboter“).'
        : captcha.grund === 'ungueltig'
          ? 'Die Sicherheitsabfrage ist abgelaufen oder ungültig. Bitte setze das Häkchen noch einmal.'
          : captcha.grund === 'domain'
            ? 'Die Sicherheitsabfrage stammt nicht von dieser Seite.'
            : 'Die Sicherheitsabfrage konnte nicht geprüft werden. Bitte versuche es später noch einmal.';
      return NextResponse.json({ error: text, code: 'captcha', grund: captcha.grund }, { status: 400 });
    }

    await adminDb.collection('user_permissions').doc(uid).set({
      userType: 'INDIVIDUAL',
      email: email,
      displayName: displayName || null,
      createdAt: new Date(),
      updatedAt: new Date(),
      isActive: true,
      permissions: {
        schiessnachweis: true,
        rwk: false,
        km: false,
        admin: false
      }
    });

    // Info-Mail über neue Registrierung senden
    try {
      const { Resend } = await import('resend');
      const resend = new Resend(process.env.RESEND_API_KEY);
      
      await resendSenden(resend, {
        from: 'RWK Einbeck <noreply@rwk-einbeck.de>',
        to: ['rwk-leiter-ksve@gmx.de'],
        subject: '🎯 Neue Schießnachweis-Registrierung',
        html: `
          <h2>Neue Benutzer-Registrierung</h2>
          <p><strong>E-Mail:</strong> ${escapeHtml(email)}</p>
          <p><strong>Name:</strong> ${escapeHtml(displayName || 'Nicht angegeben')}</p>
          <p><strong>User ID:</strong> ${uid}</p>
          <p><strong>Zeitpunkt:</strong> ${new Date().toLocaleString('de-DE')}</p>
          <p><strong>Berechtigung:</strong> Schießnachweis + Social Training</p>
          <hr>
          <p><small>Automatische Benachrichtigung vom RWK Einbeck System</small></p>
        `
      });
    } catch (emailError) {
      logError('E-Mail-Benachrichtigung fehlgeschlagen:', emailError);
      // Fehler nicht weiterwerfen - Registrierung soll trotzdem funktionieren
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logError('Fehler beim Erstellen der user_permissions:', error);
    return NextResponse.json(
      { error: 'Fehler beim Erstellen der Benutzerberechtigungen' },
      { status: 500 }
    );
  }
}
