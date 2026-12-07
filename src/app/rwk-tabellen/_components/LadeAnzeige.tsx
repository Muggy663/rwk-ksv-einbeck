"use client";
// Statusanzeige beim Laden der RWK-Tabellen: zeigt, welche Teile geladen sind, wiederholt werden
// oder fehlgeschlagen sind, und bietet bei einem Fehler "Erneut versuchen" an.
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Circle, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { anzahlFertig, type LadeSchritt } from '../_lib/lade-schritte';

function SchrittZeile({ schritt }: { schritt: LadeSchritt }) {
  let icon = <Circle className="h-4 w-4 text-muted-foreground/50" />;
  let text = 'wartet';
  let farbe = 'text-muted-foreground';
  switch (schritt.status) {
    case 'fertig':
      icon = <CheckCircle2 className="h-4 w-4 text-green-600" />;
      text = 'geladen';
      farbe = 'text-foreground';
      break;
    case 'laedt':
      icon = <Loader2 className="h-4 w-4 animate-spin text-primary" />;
      text = 'wird geladen …';
      farbe = 'text-foreground';
      break;
    case 'wiederholt':
      icon = <RefreshCw className="h-4 w-4 animate-spin text-amber-600" />;
      text = `Verbindung unterbrochen, neuer Versuch ${schritt.versuch ?? ''} von ${schritt.versucheGesamt ?? ''}`;
      farbe = 'text-amber-700 dark:text-amber-400';
      break;
    case 'fehler':
      icon = <XCircle className="h-4 w-4 text-destructive" />;
      text = 'nicht geladen';
      farbe = 'text-destructive';
      break;
  }
  return (
    <li className="flex items-center gap-2 text-sm">
      {icon}
      <span className={`font-medium ${farbe}`}>{schritt.label}</span>
      <span className="text-xs text-muted-foreground">{text}</span>
    </li>
  );
}

export function LadeAnzeige({ titel, schritte }: { titel: string; schritte: LadeSchritt[] }) {
  const fertig = anzahlFertig(schritte);
  const prozent = Math.round((fertig / Math.max(1, schritte.length)) * 100);
  const wiederholt = schritte.some(s => s.status === 'wiederholt');

  // Nach 8 Sekunden ein Hinweis, dass die Verbindung langsam ist
  const [langsam, setLangsam] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLangsam(true), 8000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="mt-6 rounded-lg border bg-card p-5 shadow-sm" role="status" aria-live="polite">
      <div className="mb-3 flex items-center gap-3">
        <Loader2 className="h-6 w-6 shrink-0 animate-spin text-primary" />
        <div className="min-w-0">
          <p className="font-semibold">Lade Daten für {titel} …</p>
          <p className="text-xs text-muted-foreground">{fertig} von {schritte.length} Teilen geladen</p>
        </div>
      </div>
      <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${prozent}%` }} />
      </div>
      <ul className="space-y-1.5">
        {schritte.map(s => <SchrittZeile key={s.key} schritt={s} />)}
      </ul>
      {(langsam || wiederholt) && (
        <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          Die Verbindung ist gerade langsam. Bitte kurz warten: Die Seite versucht es automatisch erneut und zeigt die Tabelle erst, wenn alles vollständig geladen ist.
        </p>
      )}
    </div>
  );
}

export function LadeFehler({ schritte, meldung, onRetry }: { schritte: LadeSchritt[]; meldung: string; onRetry: () => void }) {
  return (
    <Card className="mt-6 border-destructive shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center !text-destructive">
          <AlertTriangle className="mr-2 h-5 w-5" />
          Die Tabelle konnte nicht vollständig geladen werden
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">
          Damit keine falschen Zahlen angezeigt werden, zeigt die Seite bei fehlenden Daten keine unvollständige Tabelle.
          Bitte prüfe deine Internetverbindung und versuche es erneut. Bereits geladene Teile bleiben erhalten.
        </p>
        <ul className="space-y-1.5">
          {schritte.map(s => <SchrittZeile key={s.key} schritt={s} />)}
        </ul>
        <p className="text-xs text-muted-foreground">
          {/Failed to get document|offline|unavailable|Keine Antwort/i.test(meldung)
            ? 'Keine Verbindung zum Server.'
            : `Technische Meldung: ${meldung}`}
        </p>
        <Button onClick={onRetry} className="w-full sm:w-auto">
          <RefreshCw className="mr-2 h-4 w-4" />
          Erneut versuchen
        </Button>
      </CardContent>
    </Card>
  );
}
