// src/components/auth/AuthProvider.tsx
"use client";
import { useEffect, useState, useCallback, useRef, useMemo, ReactNode } from 'react';
import { logError, logWarn } from '@/lib/utils/secure-logger';
import { onAuthStateChanged, signInWithEmail, signOutUser, updateUserPassword } from '@/lib/firebase/auth';
import { AuthContext, InaktivitaetsContext, FirebaseUser, UserPermission } from './AuthContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase/config';
import { doc, getDocFromServer } from 'firebase/firestore';
import { mitWiederholung, istWiederholbar } from '@/lib/utils/retry';
import { loginUrlMitRueckkehr, bewussteAbmeldungMerken } from '@/lib/auth/login-redirect';
import { useRouter } from 'next/navigation';
import { erfolg, fehler, grundAus, info } from '@/lib/ui/rueckmeldung';

const ADMIN_EMAIL = "admin@rwk-einbeck.de";
const INACTIVITY_TIMEOUT = 10 * 60 * 1000; // 10 Minuten in Millisekunden

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true); // Firebase Auth loading
  const [error, setError] = useState<Error | null>(null); // Firebase Auth error

  const [userAppPermissions, setUserAppPermissions] = useState<UserPermission | null>(null);
  const [loadingAppPermissions, setLoadingAppPermissions] = useState<boolean>(true);
  const [appPermissionsError, setAppPermissionsError] = useState<string | null>(null);

  const { toast } = useToast();
  const router = useRouter();
  const [timeLeft, setTimeLeft] = useState(10 * 60); // 10 Minuten in Sekunden
  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  // Zeitstempel (ms) der letzten Benutzeraktivität. Grundlage für die
  // Ablaufberechnung – funktioniert auch, wenn Timer im Hintergrund pausiert
  // wurden (z. B. native App minimiert oder Bildschirm gesperrt).
  const lastActivityRef = useRef<number>(Date.now());
  // Ref auf die Abmeldung wegen Inaktivität, damit Timer-Callbacks immer die aktuelle Funktion nutzen
  const automatischeAbmeldungRef = useRef<() => Promise<void>>(async () => {});
  const [appPermissionsNetworkError, setAppPermissionsNetworkError] = useState(false);

  // Setzt nur den Aktivitäts-Zeitstempel zurück (kein vollständiger Timer-Neuaufbau).
  // Der laufende Countdown-Interval berechnet die Restzeit selbst aus diesem Wert.
  const resetInactivityTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    setTimeLeft(Math.floor(INACTIVITY_TIMEOUT / 1000));
  }, []);

  // Prüft, ob seit der letzten Aktivität real mehr Zeit als das Timeout
  // vergangen ist, und meldet ggf. ab. Wird periodisch UND beim Wiederaufwachen
  // der App aufgerufen.
  const checkInactivity = useCallback(() => {
    const elapsed = Date.now() - lastActivityRef.current;
    const remainingMs = INACTIVITY_TIMEOUT - elapsed;

    if (remainingMs <= 0) {
      automatischeAbmeldungRef.current();
      toast(info('Automatische Abmeldung', 'Du wurdest wegen Inaktivität abgemeldet. Noch nicht gespeicherte Ergebnisse bleiben auf diesem Gerät erhalten.'));
      return;
    }
    // Nur bei Änderung setzen (der Wert steckt in einem eigenen Kontext, s. u.)
    const neu = Math.max(0, Math.ceil(remainingMs / 1000));
    setTimeLeft(prev => (prev === neu ? prev : neu));
  }, [toast]);

  // Event-Listener für Benutzeraktivität + Ablaufprüfung
  useEffect(() => {
    if (!user) return;

    // Startzeitpunkt bei Anmeldung/User-Wechsel
    lastActivityRef.current = Date.now();
    setTimeLeft(Math.floor(INACTIVITY_TIMEOUT / 1000));

    // Benutzeraktivitäten überwachen. focus/blur bewusst NICHT dabei:
    // Rückkehr aus dem Hintergrund (native App) darf nicht als Aktivität
    // zählen, sondern muss den Ablauf prüfen.
    const activityEvents = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];

    const handleUserActivity = () => {
      lastActivityRef.current = Date.now();
    };

    activityEvents.forEach(event => {
      window.addEventListener(event, handleUserActivity, true);
    });

    // Hinweis: API-Aufrufe zählen bewusst NICHT mehr als Aktivität. Der Versionscheck
    // (alle 5 Minuten) hat sonst die automatische Abmeldung dauerhaft verhindert.

    // Periodische Ablaufprüfung (jede Sekunde) – berechnet Restzeit aus echtem
    // Zeitstempel, nicht durch stures Runterzählen.
    countdownTimerRef.current = setInterval(checkInactivity, 1000);

    // Beim Wiedersichtbarwerden (Tab-Wechsel / App aus Hintergrund) sofort prüfen,
    // da Timer im Hintergrund pausiert gewesen sein können.
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Capacitor: App-Rückkehr aus dem Hintergrund abfangen (Android/iOS)
    let removeAppListener: (() => void) | null = null;
    if (typeof window !== 'undefined' && (window as any).Capacitor?.isNativePlatform?.()) {
      import('@capacitor/app')
        .then(({ App }) => {
          App.addListener('appStateChange', ({ isActive }) => {
            if (isActive) checkInactivity();
          }).then((handle) => {
            removeAppListener = () => handle.remove();
          });
        })
        .catch(() => { /* Plugin nicht verfügbar – Web-Fallback über visibilitychange greift */ });
    }

    return () => {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      activityEvents.forEach(event => {
        window.removeEventListener(event, handleUserActivity, true);
      });
      document.removeEventListener('visibilitychange', handleVisibility);
      if (removeAppListener) removeAppListener();
    };
  }, [user, checkInactivity]);

  // Laufende Abfrage-Nummer: Antworten einer älteren Abfrage (z. B. nach Abmelden oder Kontowechsel)
  // dürfen die Rechte des jetzt angemeldeten Kontos nicht überschreiben.
  const rechteAbfrageRef = useRef(0);

  const fetchUserAppPermissions = useCallback(async (firebaseUser: FirebaseUser | null) => {
    const abfrage = ++rechteAbfrageRef.current;
    const veraltet = () => abfrage !== rechteAbfrageRef.current;
    if (firebaseUser) {
      if (firebaseUser.email === ADMIN_EMAIL) {
        // Super-Admin: Erstelle virtuelle Permissions
        setUserAppPermissions({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          role: 'superadmin',
          roles: ['superadmin', 'vereinsvertreter', 'km_access', 'vereinssoftware'],
          clubId: null,
          clubIds: [],
          representedClubs: []
        });
        setAppPermissionsError(null);
        setLoadingAppPermissions(false);
        return;
      }
      // Für normale Benutzer, lade Berechtigungen
      setLoadingAppPermissions(true);
      setAppPermissionsError(null);
      setAppPermissionsNetworkError(false);
      setUserAppPermissions(null); // Reset für neuen Benutzer
      try {

        const permDocRef = doc(db, "user_permissions", firebaseUser.uid);
        // Direkt vom Server mit Wiederholung: Aus dem Cache käme bei schlechtem Netz evtl. ein
        // veralteter oder gar kein Stand, und "keine Berechtigung" wäre die falsche Meldung.
        const docSnap = await mitWiederholung(() => getDocFromServer(permDocRef), { versuche: 3, wartezeitenMs: [1500, 4000], zeitlimitMs: 10000 });
        if (veraltet()) return;
        if (docSnap.exists()) {
          const permissionData = docSnap.data() as UserPermission;

          setUserAppPermissions(permissionData);
          // Fehlerprüfung basierend auf neuen und alten Rollen
          const hasLegacyRole = permissionData.role === 'vereinsvertreter' || permissionData.role === 'mannschaftsfuehrer';
          const hasClubRole = permissionData.clubRoles && Object.values(permissionData.clubRoles).some(role => 
            ['SPORTLEITER', 'VORSTAND', 'KASSENWART', 'SCHRIFTFUEHRER', 'MANNSCHAFTSFUEHRER'].includes(role)
          );
          const hasKvRole = permissionData.kvRoles && Object.values(permissionData.kvRoles).some(role => 
            ['KV_WETTKAMPFLEITER', 'KV_KM_ORGA'].includes(role)
          );
          
          if (!hasLegacyRole && !hasClubRole && !hasKvRole) {
            setAppPermissionsError("Benutzer hat keine gültige Rolle (SPORTLEITER, VORSTAND, Vereinsvertreter oder Mannschaftsführer).");
          } else if ((!permissionData.clubId || typeof permissionData.clubId !== 'string' || permissionData.clubId.trim() === '') && 
                     (!permissionData.clubIds || !Array.isArray(permissionData.clubIds) || permissionData.clubIds.length === 0) &&
                     (!permissionData.clubRoles || Object.keys(permissionData.clubRoles).length === 0) &&
                     (!permissionData.representedClubs || permissionData.representedClubs.length === 0)) {
            // Prüfe sowohl clubId (singular) als auch clubIds (plural)
            setAppPermissionsError("Benutzer ist keinem gültigen Verein zugewiesen.");
          }
        } else {
          logWarn("AuthProvider DEBUG: No permission document found for UID:", firebaseUser.uid);
          setAppPermissionsError("Keine Berechtigungen für diesen Benutzer in Firestore gefunden.");
        }
      } catch (err) {
        if (veraltet()) return;
        logError("AuthProvider DEBUG: Error fetching user permissions:", err);
        if (istWiederholbar(err)) {
          setAppPermissionsNetworkError(true);
          setAppPermissionsError("Deine Berechtigungen konnten wegen einer schlechten Verbindung nicht geladen werden. Bitte Verbindung prüfen und erneut versuchen.");
        } else {
          setAppPermissionsError("Fehler beim Laden der Benutzerberechtigungen.");
        }
      } finally {
        if (!veraltet()) setLoadingAppPermissions(false);
      }
    } else {
      // User is null (logged out)
      setUserAppPermissions(null);
      setLoadingAppPermissions(false);
      setAppPermissionsError(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged((firebaseUser) => {
      const mappedUser = firebaseUser as unknown as FirebaseUser | null;
      setUser(mappedUser);
      setLoading(false); // Auth loading finished
      fetchUserAppPermissions(mappedUser);
    });
    return () => unsubscribe();
  }, [fetchUserAppPermissions]);

  const signIn = async (email: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      await signInWithEmail(email, password);
      
      // Warte bis Auth State und Permissions geladen sind
      const waitForAuth = () => {
        return new Promise<void>((resolve) => {
          const checkAuth = () => {
            if (!loading && !loadingAppPermissions && user) {
              resolve();
            } else {
              setTimeout(checkAuth, 100);
            }
          };
          checkAuth();
        });
      };
      
      await waitForAuth();
      
      // Keine Erfolgsmeldung hier: die Seite lädt gleich komplett neu (harter Wechsel), eine Meldung würde verschwinden.
      // Weiterleitung erst nach vollständigem Auth-Load
      window.location.href = '/dashboard-auswahl';
    } catch (err: any) {
      setError(err);
      let errorMessage = err.message;
      
      // Bessere Fehlerbehandlung für häufige Firebase-Fehler
      if (err.code === 'auth/network-request-failed') {
        errorMessage = 'Netzwerkfehler. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.';
      } else if (err.code === 'auth/timeout') {
        errorMessage = 'Zeitüberschreitung. Bitte versuchen Sie es erneut.';
      } else if (err.code === 'auth/invalid-credential') {
        errorMessage = 'Ungültige Anmeldedaten. Bitte überprüfen Sie E-Mail und Passwort.';
      }
      
      toast(fehler('Anmeldung fehlgeschlagen', grundAus(errorMessage), 'Bitte prüfe E-Mail und Passwort.'));
      setLoading(false); // Wichtig: Loading auch im Fehlerfall beenden
    }
    // setLoading(false) wird durch onAuthStateChanged's setLoading(false) gehandhabt, oder hier explizit setzen
  };

  const signOut = async () => {
    setError(null);
    try {
      // Countdown-Timer beim Abmelden stoppen
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      
      // Bewusste Abmeldung: Die nächste Anmeldung springt nicht zur zuletzt offenen Seite zurück
      bewussteAbmeldungMerken();
      await signOutUser();
      // setUser(null) und fetchUserAppPermissions(null) werden durch onAuthStateChanged getriggert
      // Weiterleitung zur Login-Seite ohne Neuladen, damit die Meldung sichtbar bleibt
      toast(erfolg('Abgemeldet', 'Du wurdest abgemeldet.'));
      router.push('/login');
    } catch (err: any) {
      setError(err);
      toast(fehler('Abmelden hat nicht geklappt', grundAus(err), 'Bitte versuche es noch einmal.'));
    }
  };

  // Abmeldung wegen Inaktivität: danach zurück zur aktuellen Seite (nach erneutem Login)
  const automatischeAbmeldung = async () => {
    try {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      const rueckkehr = window.location.pathname + window.location.search;
      await signOutUser();
      router.push(loginUrlMitRueckkehr(rueckkehr));
    } catch (err: any) {
      setError(err);
    }
  };

  // Ref stets aktuell halten, damit die Inaktivitätsprüfung die aktuelle Funktion aufruft
  useEffect(() => {
    automatischeAbmeldungRef.current = automatischeAbmeldung;
  });

  const reloadAppPermissions = useCallback(() => {
    fetchUserAppPermissions(user);
  }, [fetchUserAppPermissions, user]);

  // Neue Funktion zum Ändern des Passworts
  const changePassword = async (currentPassword: string, newPassword: string) => {
    setError(null);
    if (!user) {
      throw new Error("Kein Benutzer angemeldet");
    }
    
    try {
      // Zuerst mit aktuellem Passwort erneut anmelden, um Credentials zu aktualisieren
      try {
        await signInWithEmail(user.email, currentPassword);
      } catch (signInErr: any) {
        logError("Fehler bei der Reauthentifizierung:", signInErr);
        if (signInErr.code === 'auth/invalid-credential' || signInErr.code === 'auth/wrong-password') {
          throw new Error("Das aktuelle Passwort ist nicht korrekt.");
        }
        throw signInErr;
      }
      
      // Dann Passwort ändern
      await updateUserPassword(newPassword);
      
      // Die Erfolgsmeldung zeigt das Formular (PasswordChangeForm), damit sie nicht doppelt erscheint.
    } catch (err: any) {
      setError(err);
      const errorMessage = err.message || "Ein unbekannter Fehler ist aufgetreten.";
      toast(fehler('Passwort nicht geändert', grundAus(errorMessage), 'Bitte prüfe das aktuelle Passwort und versuche es noch einmal.'));
      throw err; // Fehler weitergeben für die Behandlung im Formular
    }
  };

  // Funktionen über Refs stabil halten, damit der Kontextwert nur bei echten Änderungen neu entsteht
  const funktionenRef = useRef({ signIn, signOut, changePassword });
  funktionenRef.current = { signIn, signOut, changePassword };
  const stabileFunktionen = useMemo(() => ({
    signIn: (email: string, password: string) => funktionenRef.current.signIn(email, password),
    signOut: () => funktionenRef.current.signOut(),
    changePassword: (alt: string, neu: string) => funktionenRef.current.changePassword(alt, neu),
  }), []);

  // Die Restzeit (ändert sich jede Sekunde) steckt bewusst NICHT im Auth-Kontext: Sonst würde
  // jede Seite, die useAuth nutzt, jede Sekunde neu rendern (auf dem iPhone bei langen Tabellen spürbar).
  const value = useMemo(() => ({
    user,
    loading, // Auth loading state
    error,
    ...stabileFunktionen,
    userAppPermissions,
    loadingAppPermissions, // Permissions loading state
    appPermissionsError,
    appPermissionsNetworkError,
    reloadAppPermissions,
    resetInactivityTimer, // Exportiere die Funktion zum Zurücksetzen des Timers
  }), [user, loading, error, stabileFunktionen, userAppPermissions, loadingAppPermissions, appPermissionsError, appPermissionsNetworkError, reloadAppPermissions, resetInactivityTimer]);

  return (
    <AuthContext.Provider value={value}>
      <InaktivitaetsContext.Provider value={timeLeft}>{children}</InaktivitaetsContext.Provider>
    </AuthContext.Provider>
  );
};
