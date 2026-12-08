import type { Resend } from 'resend';

type SendePayload = Parameters<Resend['emails']['send']>[0];

/**
 * Wie resend.emails.send, wirft aber bei einer Ablehnung (z. B. Limit, ungültige Adresse,
 * fehlender Schlüssel). Resend selbst wirft dann nicht, sondern liefert `error`, das wurde
 * bisher überall übersehen und als Erfolg gewertet.
 */
export async function resendSenden(resend: Resend, payload: SendePayload) {
  const ergebnis = await resend.emails.send(payload);
  if (ergebnis.error) {
    throw new Error(`E-Mail abgelehnt (Resend): ${ergebnis.error.name ?? ''} ${ergebnis.error.message ?? ''}`.trim());
  }
  return ergebnis;
}
