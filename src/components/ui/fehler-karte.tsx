"use client";
// Einfache Fehlerkarte "Konnte nicht geladen werden. Erneut versuchen" (analog zu LadeFehler der RWK-Tabellen).
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function FehlerKarte({
  titel = 'Konnte nicht geladen werden',
  meldung,
  onRetry,
  kompakt = false,
}: {
  titel?: string;
  meldung?: string;
  onRetry: () => void;
  kompakt?: boolean;
}) {
  return (
    <div
      role="alert"
      className={`rounded-lg border border-destructive/50 bg-destructive/5 ${kompakt ? 'p-3' : 'p-5'} text-sm`}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="font-semibold text-destructive">{titel}</p>
          {meldung && <p className="text-muted-foreground">{meldung}</p>}
          <Button size="sm" variant="outline" onClick={onRetry}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Erneut versuchen
          </Button>
        </div>
      </div>
    </div>
  );
}
