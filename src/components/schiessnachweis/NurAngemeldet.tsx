"use client";
// Zeigt den Inhalt nur angemeldeten Nutzern. Sonst einen Anmelde-Hinweis, der nach dem Login
// zur Seite zurückführt (statt "Noch keine Einträge" oder einem Formular, das nicht speichern kann).
import { useEffect, useState, type ReactNode } from 'react';
import { AnmeldungErforderlich } from './AnmeldungErforderlich';

export function NurAngemeldet({ zielPfad, children }: { zielPfad: string; children: ReactNode }) {
  const [zustand, setZustand] = useState<'pruefe' | 'ja' | 'nein'>('pruefe');

  useEffect(() => {
    let abmelden: (() => void) | undefined;
    let aktiv = true;
    void import('@/lib/firebase/config').then(({ auth }) => {
      if (!aktiv) return;
      // Bekannter Nutzer: sofort anzeigen (die Anmeldung liegt auf dem Gerät, auch ohne Netz)
      if (auth.currentUser) setZustand('ja');
      abmelden = auth.onAuthStateChanged(u => setZustand(u ? 'ja' : 'nein'));
    }).catch(() => setZustand('nein'));
    return () => { aktiv = false; abmelden?.(); };
  }, []);

  if (zustand === 'pruefe') {
    return <div className="container mx-auto p-6 text-center text-muted-foreground">Lade …</div>;
  }
  if (zustand === 'nein') {
    return (
      <div className="container mx-auto p-4 sm:p-6">
        <AnmeldungErforderlich zielPfad={zielPfad} />
      </div>
    );
  }
  return <>{children}</>;
}
