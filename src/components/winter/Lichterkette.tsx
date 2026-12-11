"use client";
// Blinkende Lichterkette an der Unterkante der Kopfleiste (nur in der Winterzeit).
import { useWinterzeit } from './useWinterzeit';

const FARBEN = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316', '#e879f9'];
const ANZAHL = 48;

export function Lichterkette() {
  const { phase, schneeAn, ruhig } = useWinterzeit();
  if (!phase || !schneeAn) return null;
  return (
    <div className="winter-lichterkette pointer-events-none absolute left-0 right-0 -bottom-[9px] h-[14px] overflow-hidden" aria-hidden="true">
      {/* Kabel */}
      <div className="absolute left-0 right-0 top-[3px] h-px bg-emerald-900/60 dark:bg-emerald-300/40" />
      <div className="flex justify-between px-1">
        {Array.from({ length: ANZAHL }, (_, i) => (
          <span
            key={i}
            className={ruhig ? 'winter-birne' : 'winter-birne winter-birne-blinkt'}
            style={{
              backgroundColor: FARBEN[i % FARBEN.length],
              color: FARBEN[i % FARBEN.length],
              animationDelay: `${(i % 4) * 0.45}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
