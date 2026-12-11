"use client";
// Gruß-Karte auf der Startseite: Advent -> Weihnachten -> Silvester -> Neujahr, mit Countdown.
import { winterGruss } from '@/lib/utils/winterzeit';
import { schneeUmschalten, useWinterzeit } from './useWinterzeit';

export function WeihnachtsGruss() {
  const { phase, tag, schneeAn, ruhig } = useWinterzeit();
  if (!phase || !tag) return null;
  const gruss = winterGruss(phase, tag);
  const feuerwerk = phase === 'silvester' || phase === 'neujahr';

  return (
    <section
      className="winter-gruss relative mb-6 overflow-hidden rounded-2xl border-2 border-yellow-300 p-5 sm:p-6 text-white shadow-xl"
      aria-label="Weihnachts- und Neujahrsgruß"
    >
      {/* Funkelnde Deko im Hintergrund */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {['8%:18%', '22%:72%', '41%:12%', '63%:80%', '78%:22%', '90%:62%', '52%:45%'].map((pos, i) => {
          const [l, t] = pos.split(':');
          return (
            <span
              key={pos}
              className={ruhig ? 'winter-funkeln-ruhig absolute' : 'winter-funkeln absolute'}
              style={{ left: l, top: t, animationDelay: `${i * 0.6}s`, fontSize: i % 2 ? 14 : 20 }}
            >
              {feuerwerk ? (i % 2 ? '✨' : '🎇') : (i % 2 ? '✨' : '⭐')}
            </span>
          );
        })}
      </div>

      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="hidden sm:block text-6xl leading-none select-none" aria-hidden="true">
          {feuerwerk ? '🎆' : '🎄'}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold drop-shadow" style={{ color: 'white' }}>{gruss.titel}</h2>
          <p className="mt-1 text-sm sm:text-base text-white/95" style={{ color: 'rgba(255,255,255,0.95)' }}>{gruss.text}</p>
          <p className="mt-2 text-sm font-semibold text-yellow-200" style={{ color: '#fef08a' }}>– Euer KSV Einbeck</p>
        </div>
        {gruss.hinweis && (
          <div className="shrink-0 rounded-xl bg-white/15 px-4 py-2 text-center text-sm font-semibold backdrop-blur-sm ring-1 ring-white/30">
            {gruss.hinweis}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => schneeUmschalten(!schneeAn)}
        className="relative mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium ring-1 ring-white/30 hover:bg-white/25"
        style={{ color: 'white' }}
      >
        {schneeAn ? '❄ Schnee und Lichter ausschalten' : '❄ Schnee und Lichter einschalten'}
      </button>
    </section>
  );
}

/** Kleine Weihnachtsmütze, schräg auf dem Logo (Elternelement muss relative sein). */
export function Weihnachtsmuetze() {
  const { phase } = useWinterzeit();
  if (!phase || phase === 'neujahr') return null;
  return (
    <svg
      className="pointer-events-none absolute z-20"
      style={{ width: 70, top: -30, left: 'calc(50% + 22px)', transform: 'rotate(22deg)' }}
      viewBox="0 0 100 80"
      aria-hidden="true"
    >
      <path d="M12 62 C 30 20, 60 4, 86 18 C 70 22, 62 40, 60 62 Z" fill="#dc2626" />
      <path d="M86 18 C 70 22, 62 40, 60 62 L 66 62 C 68 44, 74 28, 88 22 Z" fill="#991b1b" opacity="0.5" />
      <rect x="4" y="58" width="66" height="16" rx="8" fill="#ffffff" />
      <circle cx="88" cy="18" r="9" fill="#ffffff" />
    </svg>
  );
}
