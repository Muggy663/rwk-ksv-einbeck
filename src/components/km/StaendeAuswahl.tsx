"use client";
// Auswahl der Schießstände für Startlisten. Maßgeblich sind die Häkchen: genau diese Stände bekommt die Startliste.
// Die "Schnellwahl" setzt nur die Häkchen für einen Bereich (z. B. 4 bis 9) und ist keine zweite Einstellung.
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
  const knopf = 'px-2 py-1 border rounded bg-white hover:bg-gray-100 dark:bg-gray-800 dark:hover:bg-gray-700';

  return (
    <div>
      <label className={`${labelClassName} flex items-center gap-1`}>
        {titel} ({value.length}){value.length > 0 ? `: ${standeKurztext(value)}` : ''}
        <HelpTooltip text="Angehakt sind die Stände, die für diese Startliste zur Verfügung stehen. Genau diese Stände bekommt die Startliste, die Starter werden der Reihe nach darauf verteilt. Es müssen nicht alle sein und es muss nicht bei Stand 1 losgehen: Schießt ihr z. B. Luftpistole an Stand 4 bis 9 und 101, 102, hake nur diese an. Stand 101 und 102 sind nur für Lichtgewehr und Lichtpistole. Die Schnellwahl darunter spart nur das einzelne Anhaken: Sie setzt die Häkchen für einen Bereich, du kannst danach einzelne Häkchen von Hand ändern." />
      </label>
      <div className="flex flex-wrap gap-1 mb-2">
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
      <div className="flex flex-wrap items-center gap-1.5 text-xs border border-dashed rounded p-1.5 bg-gray-50 dark:bg-gray-900/40">
        <span className="font-medium">Schnellwahl (setzt die Häkchen oben):</span>
        <span>von</span>
        <input
          type="number" min={1} max={MAX_STAND_EINGABE} value={von} onChange={(e) => setVon(e.target.value)}
          className="w-14 p-1 border rounded" aria-label="Erster Stand"
        />
        <span>bis</span>
        <input
          type="number" min={1} max={MAX_STAND_EINGABE} value={bis} onChange={(e) => setBis(e.target.value)}
          className="w-14 p-1 border rounded" aria-label="Letzter Stand"
        />
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={mitSonder} onChange={(e) => setMitSonder(e.target.checked)} className="w-3 h-3" />
          101 und 102 dazu
          <HelpTooltip iconClassName="h-3.5 w-3.5" text="Auf Stand 101 und 102 darf nur Lichtgewehr und Lichtpistole geschossen werden (Lichtgewehr, Lichtgewehr 3-stellung, Faszination Lichtgewehr, Lichtpistole, Faszination Lichtpistole). Alle anderen Disziplinen bekommen diese Stände nie, die Startliste hält sich daran. Lichtgewehr und Lichtpistole dürfen auch die normalen Stände nutzen." />
        </label>
        <button type="button" className={knopf} onClick={() => setze(standBereichMitSonder(Number(von), Number(bis), mitSonder))}>
          Häkchen setzen
        </button>
        <span className="text-gray-400">|</span>
        <button type="button" className={knopf} onClick={() => setze(standBereichMitSonder(1, 15, mitSonder))}>
          Alle 1-15
        </button>
        <button type="button" className={knopf} onClick={() => onChange([])}>
          Alle abwählen
        </button>
      </div>
    </div>
  );
}
