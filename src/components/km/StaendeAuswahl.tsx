"use client";
// Auswahl der Schießstände für Startlisten: Häkchen für 1 bis 15 (und 101/102) plus Schnellwahl "von bis".
// Die Stände müssen nicht bei 1 beginnen (z. B. Luftpistole ab Stand 4).
import { useState } from 'react';
import { HelpTooltip } from '@/components/ui/help-tooltip';
import { auswahlListe, standBereichMitSonder, standeKurztext, MAX_STAND_EINGABE } from '@/lib/km/staende';

interface Props {
  value: number[];
  onChange: (staende: number[]) => void;
  /** Überschrift, Standard "Stände" */
  titel?: string;
  /** Beschriftung für Textfarbe in der dunklen/hellen Oberfläche */
  labelClassName?: string;
}

export function StaendeAuswahl({ value, onChange, titel = 'Stände', labelClassName = 'block text-sm font-medium text-gray-700 mb-1' }: Props) {
  const [von, setVon] = useState('1');
  const [bis, setBis] = useState('9');
  const [mitSonder, setMitSonder] = useState(false);
  const liste = auswahlListe(value);
  const setze = (neu: number[]) => onChange([...new Set(neu)].sort((a, b) => a - b));

  return (
    <div>
      <label className={`${labelClassName} flex items-center gap-1`}>
        {titel} ({value.length}){value.length > 0 ? `: ${standeKurztext(value)}` : ''}
        <HelpTooltip text="Hier stehen die Stände, die für diese Startliste zur Verfügung stehen. Es müssen nicht alle sein und es muss nicht bei Stand 1 losgehen: Schießt ihr z. B. Luftpistole an Stand 4 bis 9, hake nur 4 bis 9 an. Mit „Von … bis …“ markierst du einen ganzen Bereich auf einmal (ersetzt die bisherige Auswahl). Setzt du bei „101 und 102 dazu“ ein Häkchen, kommen die Sonderstände 101 und 102 zum Bereich dazu (z. B. Lichtpunkt und Luftpistole: von 4 bis 9 und 101, 102). Die Starter werden in dieser Reihenfolge verteilt: erst 4 bis 9, dann 101 und 102. Die Starter werden der Reihe nach auf die angehakten Stände verteilt." />
      </label>
      <div className="flex flex-wrap gap-1 mb-1.5">
        {liste.map((stand) => (
          <label key={stand} className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={value.includes(stand)}
              onChange={(e) => setze(e.target.checked ? [...value, stand] : value.filter((s) => s !== stand))}
              className="w-3 h-3"
            />
            {stand}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span>Von</span>
        <input
          type="number" min={1} max={MAX_STAND_EINGABE} value={von} onChange={(e) => setVon(e.target.value)}
          className="w-14 p-1 border rounded" aria-label="Erster Stand"
        />
        <span>bis</span>
        <input
          type="number" min={1} max={MAX_STAND_EINGABE} value={bis} onChange={(e) => setBis(e.target.value)}
          className="w-14 p-1 border rounded" aria-label="Letzter Stand"
        />
        <button type="button" className="px-2 py-1 border rounded hover:bg-gray-100 dark:hover:bg-gray-700" onClick={() => setze(standBereichMitSonder(Number(von), Number(bis), mitSonder))}>
          Bereich wählen
        </button>
        <label className="flex items-center gap-1 ml-1">
          <input type="checkbox" checked={mitSonder} onChange={(e) => setMitSonder(e.target.checked)} className="w-3 h-3" />
          101 und 102 dazu
        </label>
        <button type="button" className="px-2 py-1 border rounded hover:bg-gray-100 dark:hover:bg-gray-700" onClick={() => setze(standBereichMitSonder(1, 15, mitSonder))}>
          Alle 1-15
        </button>
        <button type="button" className="px-2 py-1 border rounded hover:bg-gray-100 dark:hover:bg-gray-700" onClick={() => onChange([])}>
          Keine
        </button>
      </div>
    </div>
  );
}
