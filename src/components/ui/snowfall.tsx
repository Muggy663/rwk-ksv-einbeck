"use client";
// Schneefall über der ganzen App. Nur CSS-Animation (transform), keine Klicks abgefangen,
// weniger Flocken auf dem Handy, pausiert im Hintergrund-Tab, startet erst nach dem Inhalt.
import { useEffect, useState } from 'react';

interface Flocke {
  id: number;
  links: number;
  dauer: number;
  verzoegerung: number;
  deckkraft: number;
  groesse: number;
  schwung: number;
  zeichen: string;
}

const ZEICHEN = ['❄', '❅', '❆', '•', '•'];

export function Snowfall() {
  const [flocken, setFlocken] = useState<Flocke[]>([]);
  const [sichtbar, setSichtbar] = useState(true);

  useEffect(() => {
    // Erst nach 2 Sekunden: Inhalte und Tabellen haben Vorrang
    const start = setTimeout(() => {
      const anzahl = window.innerWidth < 768 ? 28 : 60;
      setFlocken(Array.from({ length: anzahl }, (_, i) => {
        const dauer = Math.random() * 10 + 9;
        return {
          id: i,
          links: Math.random() * 100,
          dauer,
          // negative Verzögerung: Der Himmel ist sofort verteilt voll statt in einer Welle
          verzoegerung: -Math.random() * dauer,
          deckkraft: Math.random() * 0.6 + 0.35,
          groesse: Math.random() * 10 + 8,
          schwung: (Math.random() * 2 + 1.5) * (Math.random() < 0.5 ? -1 : 1),
          zeichen: ZEICHEN[i % ZEICHEN.length],
        };
      }));
    }, 2000);
    const beiSicht = () => setSichtbar(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', beiSicht);
    return () => {
      clearTimeout(start);
      document.removeEventListener('visibilitychange', beiSicht);
    };
  }, []);

  if (flocken.length === 0) return null;

  return (
    <div className="winter-schnee fixed inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 30 }} aria-hidden="true">
      {flocken.map((f) => (
        <div
          key={f.id}
          className="winter-flocke-fall"
          style={{
            left: `${f.links}%`,
            animationDuration: `${f.dauer}s`,
            animationDelay: `${f.verzoegerung}s`,
            animationPlayState: sichtbar ? 'running' : 'paused',
          }}
        >
          <div
            className="winter-flocke"
            style={{
              opacity: f.deckkraft,
              fontSize: `${f.groesse}px`,
              animationDuration: `${Math.abs(f.schwung)}s`,
              animationDirection: f.schwung < 0 ? 'alternate-reverse' : 'alternate',
              animationPlayState: sichtbar ? 'running' : 'paused',
            }}
          >
            {f.zeichen}
          </div>
        </div>
      ))}
    </div>
  );
}
