"use client";
// Schalter für Schnee und Lichterkette in der Kopfleiste (nur in der Winterzeit sichtbar).
import { Button } from '@/components/ui/button';
import { schneeUmschalten, useWinterzeit } from './useWinterzeit';

export function WinterSchalter() {
  const { phase, schneeAn } = useWinterzeit();
  if (!phase) return null;
  const text = schneeAn ? 'Schnee und Lichter ausschalten' : 'Schnee und Lichter einschalten';
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => schneeUmschalten(!schneeAn)}
      className="flex items-center gap-2"
      title={text}
      aria-label={text}
      aria-pressed={schneeAn}
    >
      <span className={schneeAn ? 'text-lg' : 'text-lg opacity-40 grayscale'} aria-hidden="true">❄</span>
      <span className="hidden sm:inline">{schneeAn ? 'Schnee' : 'Schnee aus'}</span>
    </Button>
  );
}
