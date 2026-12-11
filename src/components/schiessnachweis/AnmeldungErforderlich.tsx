"use client";
// Hinweis „Anmeldung erforderlich“ mit Login-Button, der nach der Anmeldung zur Ausgangsseite zurückführt.
import Link from 'next/link';
import { LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { loginUrlMitRueckkehr } from '@/lib/auth/login-redirect';

interface AnmeldungErforderlichProps {
  /** Seite, zu der nach dem Login zurückgekehrt wird, z. B. "/schiessnachweis/profil". */
  zielPfad: string;
  titel?: string;
  text?: string;
  buttonText?: string;
}

export function AnmeldungErforderlich({
  zielPfad,
  titel = 'Anmeldung erforderlich',
  text = 'Für den Schießnachweis brauchst du einen kostenlosen Account.',
  buttonText = 'Anmelden',
}: AnmeldungErforderlichProps) {
  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader className="text-center">
        <CardTitle className="text-xl">{titel}</CardTitle>
        <CardDescription className="text-base">{text}</CardDescription>
      </CardHeader>
      <CardContent className="text-center">
        <Button asChild size="lg" className="h-12 w-full sm:w-auto sm:px-8">
          <Link href={loginUrlMitRueckkehr(zielPfad)}>
            <LogIn className="mr-2 h-5 w-5" aria-hidden="true" />
            {buttonText}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
