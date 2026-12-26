"use client";
// Sichtbares "Ich bin kein Roboter"-Kästchen (reCAPTCHA v2, Typ "Kästchen").
// Anders als ReCaptcha.tsx gibt es hier keinen "bypass": Ohne Token bleibt die Registrierung gesperrt.
import { useEffect, useRef, useState } from 'react';

interface Props {
  onVerify: (token: string | null) => void;
  /** Erhöhen, um das Kästchen zurückzusetzen (z. B. nach einem Fehler, ein Token gilt nur einmal). */
  zuruecksetzen?: number;
}

declare global {
  interface Window {
    grecaptcha: any;
    onRecaptchaKaestchenLoad?: () => void;
  }
}

export function RecaptchaKaestchen({ onVerify, zuruecksetzen = 0 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<number | null>(null);
  const onVerifyRef = useRef(onVerify);
  onVerifyRef.current = onVerify;
  const [ladeFehler, setLadeFehler] = useState(false);

  useEffect(() => {
    let abgebrochen = false;
    const rendern = () => {
      if (abgebrochen || widgetId.current !== null || !containerRef.current || !window.grecaptcha?.render) return;
      try {
        widgetId.current = window.grecaptcha.render(containerRef.current, {
          sitekey: process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY,
          callback: (token: string) => onVerifyRef.current(token),
          'expired-callback': () => onVerifyRef.current(null),
          'error-callback': () => onVerifyRef.current(null),
        });
      } catch {
        setLadeFehler(true);
      }
    };
    if (window.grecaptcha?.render) {
      rendern();
    } else {
      window.onRecaptchaKaestchenLoad = rendern;
      if (!document.querySelector('script[data-recaptcha-kaestchen]')) {
        const script = document.createElement('script');
        script.src = 'https://www.google.com/recaptcha/api.js?onload=onRecaptchaKaestchenLoad&render=explicit&hl=de';
        script.async = true;
        script.defer = true;
        script.dataset.recaptchaKaestchen = '1';
        script.onerror = () => setLadeFehler(true);
        document.head.appendChild(script);
      }
    }
    return () => { abgebrochen = true; };
  }, []);

  useEffect(() => {
    if (zuruecksetzen > 0 && widgetId.current !== null && window.grecaptcha) {
      try { window.grecaptcha.reset(widgetId.current); } catch { /* ignorieren */ }
      onVerifyRef.current(null);
    }
  }, [zuruecksetzen]);

  return (
    <div>
      <div ref={containerRef} />
      {ladeFehler && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          Die Sicherheitsabfrage konnte nicht geladen werden. Bitte lade die Seite neu und schalte Werbeblocker für diese Seite aus.
        </p>
      )}
    </div>
  );
}
