"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { loginUrlMitRueckkehr, sicherenRedirectPfad } from '@/lib/auth/login-redirect';

export default function SchiessnachweisLoginPage() {
  const router = useRouter();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ziel =
      sicherenRedirectPfad(params.get('redirect')) ||
      sicherenRedirectPfad(params.get('next')) ||
      '/schiessnachweis';
    router.replace(loginUrlMitRueckkehr(ziel));
  }, [router]);

  return null;
}
