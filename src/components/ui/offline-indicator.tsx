// src/components/ui/offline-indicator.tsx
"use client";
import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { WifiOff, Wifi } from 'lucide-react';
import { VERBINDUNGSPROBLEM_EREIGNIS } from '@/lib/utils/verbindung';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(true);
  const [showOfflineMessage, setShowOfflineMessage] = useState(false);
  const [schwach, setSchwach] = useState(false);

  useEffect(() => {
    const updateOnlineStatus = () => {
      const online = navigator.onLine;
      setIsOnline(online);
      
      if (!online) {
        setShowOfflineMessage(true);
      } else if (showOfflineMessage) {
        // Zeige kurz "Wieder online" Nachricht
        setTimeout(() => {
          setShowOfflineMessage(false);
        }, 3000);
      }
    };

    // Initial check
    updateOnlineStatus();

    // Event listeners
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);

    // navigator.onLine ist auf dem iPhone im schwachen Mobilfunk meist "online". Deshalb melden
    // Seiten fehlgeschlagene Anfragen selbst (lib/utils/verbindung.ts); dann kurz "Schwache Verbindung".
    let ausblenden: ReturnType<typeof setTimeout> | null = null;
    const beiProblem = () => {
      setSchwach(true);
      if (ausblenden) clearTimeout(ausblenden);
      ausblenden = setTimeout(() => setSchwach(false), 8000);
    };
    window.addEventListener(VERBINDUNGSPROBLEM_EREIGNIS, beiProblem);

    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
      window.removeEventListener(VERBINDUNGSPROBLEM_EREIGNIS, beiProblem);
      // Läuft noch ein Ausblende-Timer, Hinweis beim Neuaufbau nicht hängen lassen
      if (ausblenden) { clearTimeout(ausblenden); setSchwach(false); }
    };
  }, [showOfflineMessage]);

  if (!showOfflineMessage && schwach) {
    return (
      <div className="fixed left-4 right-4 z-[100001] md:left-auto md:right-4 md:w-80" style={{ top: "calc(env(safe-area-inset-top, 0px) + 1rem)" }} role="status">
        <Card className="shadow-lg border-amber-200 bg-amber-50">
          <CardContent className="p-3">
            <div className="flex items-center gap-3">
              <WifiOff className="h-5 w-5 flex-shrink-0 text-amber-600" />
              <div className="flex-1">
                <p className="text-sm font-medium text-amber-800">Schwache Verbindung</p>
                <p className="text-xs text-amber-600">Daten werden erneut angefragt. Bitte kurz warten.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!showOfflineMessage) {
    return null;
  }

  return (
    <div className="fixed top-[calc(env(safe-area-inset-top,0px)+1rem)] left-4 right-4 z-50 md:left-auto md:right-4 md:w-80">
      <Card className={`shadow-lg ${isOnline ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50'}`}>
        <CardContent className="p-3">
          <div className="flex items-center gap-3">
            <div className="flex-shrink-0">
              {isOnline ? (
                <Wifi className="h-5 w-5 text-green-600" />
              ) : (
                <WifiOff className="h-5 w-5 text-amber-600" />
              )}
            </div>
            <div className="flex-1">
              <p className={`text-sm font-medium ${isOnline ? 'text-green-800' : 'text-amber-800'}`}>
                {isOnline ? 'Wieder online' : 'Keine Internetverbindung'}
              </p>
              <p className={`text-xs ${isOnline ? 'text-green-600' : 'text-amber-600'}`}>
                {isOnline 
                  ? 'Alle Funktionen sind wieder verfügbar.'
                  : 'Einige Funktionen sind möglicherweise eingeschränkt.'
                }
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
