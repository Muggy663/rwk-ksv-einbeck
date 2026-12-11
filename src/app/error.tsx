"use client";
// Fehlerseite für Seitenfehler (innerhalb der App-Hülle). Ohne diese Seite zeigte Next.js eine
// leere Standardseite ohne Knopf; in der Homescreen-App musste man die App dann beenden.
import { useEffect } from 'react';
import { logError } from '@/lib/utils/secure-logger';
import { istChunkFehler, neuLadenWennErreichbar } from '@/lib/utils/chunk-fehler';

export default function Fehler({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    logError('Seitenfehler:', error);
    // Nach einem Update fehlen Teile der alten Version: einmal automatisch neu laden
    if (istChunkFehler(error)) void neuLadenWennErreichbar();
  }, [error]);

  return (
    <div className="mx-auto mt-10 max-w-lg rounded-lg border border-amber-400 bg-amber-50 p-6 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
      <p className="text-lg font-semibold">Diese Seite konnte nicht angezeigt werden</p>
      <p className="mt-2 text-sm">
        Das passiert meist bei einer schlechten Verbindung oder direkt nach einem Update der App.
        Bereits gespeicherte Daten sind davon nicht betroffen.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Erneut versuchen
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-md border border-amber-500 px-4 py-2 text-sm font-medium"
        >
          Seite neu laden
        </button>
      </div>
    </div>
  );
}
