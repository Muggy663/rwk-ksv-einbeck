"use client";
// Hinweis auf Einträge, die nur auf diesem Gerät gesichert und noch nicht übertragen sind.
import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudUpload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SchießnachweisService } from '@/lib/services/schiessnachweis-service';

export function AusstehendHinweis({ beiUebertragen }: { beiUebertragen?: () => void }) {
  const [anzahl, setAnzahl] = useState(0);
  const [laeuft, setLaeuft] = useState(false);
  const [rueckmeldung, setRueckmeldung] = useState<string | null>(null);
  const rueckruf = useRef(beiUebertragen);
  rueckruf.current = beiUebertragen;

  const zaehlen = useCallback(async () => {
    setAnzahl(await SchießnachweisService.anzahlAusstehend());
  }, []);

  useEffect(() => {
    void zaehlen();
    const nachUebertragung = () => { void zaehlen(); rueckruf.current?.(); };
    window.addEventListener('rwk:schiessnachweis-uebertragen', nachUebertragung);
    return () => window.removeEventListener('rwk:schiessnachweis-uebertragen', nachUebertragung);
  }, [zaehlen]);

  if (anzahl === 0) return null;

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100 sm:flex-row sm:items-center">
      <CloudUpload className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="flex-1">
        {anzahl === 1 ? '1 Eintrag ist' : `${anzahl} Einträge sind`} nur auf diesem Gerät gesichert und noch nicht übertragen
        (schwache Verbindung). Das passiert automatisch, sobald wieder Netz da ist.
        {rueckmeldung && <span className="mt-1 block font-medium">{rueckmeldung}</span>}
      </p>
      <Button
        size="sm"
        variant="outline"
        disabled={laeuft}
        onClick={async () => {
          setLaeuft(true);
          setRueckmeldung(null);
          const n = await SchießnachweisService.uebertrageAusstehende();
          await zaehlen();
          setLaeuft(false);
          setRueckmeldung(n > 0 ? `${n} übertragen.` : 'Noch keine Verbindung zum Server. Später erneut versuchen.');
        }}
      >
        {laeuft ? 'Übertrage …' : 'Jetzt übertragen'}
      </Button>
    </div>
  );
}
