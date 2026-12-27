"use client";
// Gemeinsamer Zustand für den Winterzauber: aktuelle Phase und ob Schnee/Lichter gewünscht sind.
import { useEffect, useState } from 'react';
import { phaseAusVorschau, tagInDeutschland, winterPhase, type Kalendertag, type WinterPhase } from '@/lib/utils/winterzeit';
import { speicherLesen, speicherSchreiben } from '@/lib/utils/safe-storage';

const SCHNEE_KEY = 'rwk:winter-schnee';
const VORSCHAU_KEY = 'rwk:winter-vorschau';
const EREIGNIS = 'rwk:winter-schnee';

function vorschauLesen(): WinterPhase | 'aus' | null {
  try {
    const ausUrl = phaseAusVorschau(new URLSearchParams(window.location.search).get('winter'));
    if (ausUrl) {
      sessionStorage.setItem(VORSCHAU_KEY, ausUrl);
      return ausUrl;
    }
    return phaseAusVorschau(sessionStorage.getItem(VORSCHAU_KEY));
  } catch {
    return null;
  }
}

export function schneeUmschalten(an: boolean): void {
  speicherSchreiben(SCHNEE_KEY, an ? 'an' : 'aus');
  window.dispatchEvent(new CustomEvent(EREIGNIS, { detail: an }));
}

export function useWinterzeit(): { phase: WinterPhase | null; tag: Kalendertag | null; schneeAn: boolean; ruhig: boolean } {
  const [phase, setPhase] = useState<WinterPhase | null>(null);
  const [tag, setTag] = useState<Kalendertag | null>(null);
  const [schneeAn, setSchneeAn] = useState(true);
  const [ruhig, setRuhig] = useState(false);

  useEffect(() => {
    // Erst nach dem Laden im Browser bestimmen (kein Unterschied zwischen Server- und Browser-Darstellung)
    let letzterTag = '';
    const bestimmen = () => {
      const heute = tagInDeutschland();
      const schluessel = `${heute.jahr}-${heute.monat}-${heute.tag}`;
      if (schluessel === letzterTag) return; // nur bei Tageswechsel neu setzen
      letzterTag = schluessel;
      const vorschau = vorschauLesen();
      const echt = winterPhase(heute);
      const gewaehlt = vorschau === 'aus' ? null : (vorschau ?? echt);
      // Vorschau einer anderen Phase: passendes Beispieldatum, damit der Countdown stimmig ist
      const jahr = heute.monat === 1 ? heute.jahr - 1 : heute.jahr;
      const beispiel: Record<WinterPhase, Kalendertag> = {
        advent: { jahr, monat: 12, tag: 10 },
        weihnachten: { jahr, monat: 12, tag: 24 },
        silvester: { jahr, monat: 12, tag: 29 },
        neujahr: { jahr: jahr + 1, monat: 1, tag: 1 },
      };
      setTag(gewaehlt && gewaehlt !== echt ? beispiel[gewaehlt] : heute);
      setPhase(gewaehlt);
    };
    bestimmen();
    // Seite bleibt oft lange offen (z. B. über Mitternacht an Silvester): jede Minute und beim
    // Zurückkehren in den Tab prüfen, ob ein neuer Tag und damit evtl. eine neue Phase begonnen hat
    const takt = setInterval(bestimmen, 60_000);
    const beiSichtbar = () => { if (document.visibilityState === 'visible') bestimmen(); };
    document.addEventListener('visibilitychange', beiSichtbar);
    setSchneeAn(speicherLesen(SCHNEE_KEY) !== 'aus');
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    setRuhig(!!mq?.matches);
    const beiBewegung = (e: MediaQueryListEvent) => setRuhig(e.matches);
    mq?.addEventListener?.('change', beiBewegung);
    const beiSchalter = (e: Event) => setSchneeAn((e as CustomEvent<boolean>).detail);
    window.addEventListener(EREIGNIS, beiSchalter);
    return () => {
      clearInterval(takt);
      document.removeEventListener('visibilitychange', beiSichtbar);
      mq?.removeEventListener?.('change', beiBewegung);
      window.removeEventListener(EREIGNIS, beiSchalter);
    };
  }, []);

  return { phase, tag, schneeAn, ruhig };
}
