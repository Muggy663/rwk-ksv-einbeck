"use client";
// Gemeinsame Fehlerkarte für Admin-Seiten: zeigt, dass Daten nicht vom Server geladen werden konnten,
// und bietet "Erneut versuchen" an. Aktionen, die auf diesen Daten beruhen, bleiben gesperrt.
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function ladeFehlerText(fehler: unknown): string {
  const meldung = fehler instanceof Error ? fehler.message : String(fehler ?? 'Unbekannter Fehler');
  return /Failed to get document|offline|unavailable|Keine Antwort/i.test(meldung)
    ? 'Keine Verbindung zum Server.'
    : meldung;
}

export function AdminLadeFehler({
  titel = 'Daten konnten nicht geladen werden',
  meldung,
  onRetry,
}: {
  titel?: string;
  meldung: string;
  onRetry: () => void;
}) {
  return (
    <Card className="border-destructive shadow-lg" role="alert">
      <CardHeader>
        <CardTitle className="flex items-center !text-destructive">
          <AlertTriangle className="mr-2 h-5 w-5" />
          {titel}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm">
          Damit nichts anhand unvollständiger Daten geändert wird, sind die betroffenen Aktionen gesperrt.
          Bitte Internetverbindung prüfen und erneut versuchen.
        </p>
        <p className="text-xs text-muted-foreground">{meldung}</p>
        <Button onClick={onRetry} className="w-full sm:w-auto">
          <RefreshCw className="mr-2 h-4 w-4" />
          Erneut versuchen
        </Button>
      </CardContent>
    </Card>
  );
}
