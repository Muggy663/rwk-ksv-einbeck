"use client";
import { type ReactNode, createContext, useContext, useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { logError, logWarn } from '@/lib/utils/secure-logger';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, Users, UserCircle, ListChecks, ArrowLeft, LogOut, Building, Loader2, ShieldAlert, UserCog, CalendarDays, FileText } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useClubContext } from '@/contexts/ClubContext';
import { deriveUserClubIds } from '@/lib/clubs/userClubs';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import type { UserPermission, VereinContextType } from '@/types/rwk';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { PasswordChangePrompt } from '@/components/auth/PasswordChangePrompt';
import { ClubSwitcher } from '@/components/ui/club-switcher';

const ADMIN_EMAIL = "admin@rwk-einbeck.de";

const VereinContext = createContext<VereinContextType | undefined>(undefined);

export const useVereinAuth = (): VereinContextType => {
  const context = useContext(VereinContext);
  if (context === undefined) {
    throw new Error('useVereinAuth must be used within a VereinLayout\'s VereinContext.Provider');
  }
  return context;
};

interface VereinLayoutProps {
  children: ReactNode;
}

const vereinNavItems = [
  { href: '/verein/dashboard', label: 'Übersicht', icon: LayoutDashboard },
  { href: '/verein/mannschaften', label: 'Meine Mannschaften', icon: Users },
  { href: '/mitglieder', label: 'Mitglieder', icon: UserCircle },
  { href: '/verein/ergebnisse', label: 'Ergebnisse erfassen', icon: ListChecks },
  { href: '/verein/handtabellen', label: 'Handtabellen', icon: FileText },
  { href: '/termine', label: 'Terminkalender', icon: CalendarDays },
  { href: '/termine/add', label:'Termin hinzufügen', icon: CalendarDays },
  { href: '/verein/team-managers', label: 'Mannschaftsführer', icon: UserCog },
];

export default function VereinLayout({ children }: VereinLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  
  const {
    user,
    loading: authLoading,
    userAppPermissions,
    loadingAppPermissions,
    appPermissionsError: authProviderPermissionError,
    appPermissionsNetworkError,
    reloadAppPermissions,
    signOut
  } = useAuth();

  // State for derived permission error specific to this layout's logic
  const [derivedPermissionError, setDerivedPermissionError] = useState<string | null>(null);
  // State for the UserPermission object to be passed to context
  // Initialize to a specific value (e.g., false) to distinguish from null after loading
  const [userPermissionForContext, setUserPermissionForContext] = useState<UserPermission | null | false>(false);
  // State for the array of club IDs the user is assigned to
  const [assignedClubIdArray, setAssignedClubIdArray] = useState<string[]>([]);
  // Aktiver Verein kommt aus dem gemeinsamen ClubContext (Single Source of Truth).
  const { activeClubId: currentClubId, setActiveClubId: setCurrentClubId, isLoading: clubLoading } = useClubContext();
  // Combined loading state
  const [combinedLoading, setCombinedLoading] = useState(true);

  // Logout-Handler
  const handleLogout = async () => {
    try {
      // signOut meldet "Du wurdest abgemeldet." und leitet selbst zur Anmeldeseite weiter
      await signOut();
    } catch (error) {
      logError("Logout error:", error);
    }
  };

  // Entferne alle Onboarding-Dialoge beim Laden der Seite
  useEffect(() => {
    const removeOnboardingDialogs = () => {
      // Alle Dialoge im DOM finden
      const dialogs = document.querySelectorAll('dialog');
      
      // Alle Dialoge durchgehen
      dialogs.forEach(dialog => {
        // Wenn der Dialog den Text "Willkommen bei der RWK Einbeck App" enthält
        if (dialog.textContent && dialog.textContent.includes('Willkommen bei der RWK Einbeck App')) {
          // Dialog aus dem DOM entfernen
          dialog.remove();

        }
      });
      
      // Auch nach Buttons suchen, die das Onboarding öffnen könnten
      const onboardingButtons = document.querySelectorAll('button');
      onboardingButtons.forEach(button => {
        if (button.textContent && button.textContent.includes('Einführung starten')) {
          // Button deaktivieren
          button.disabled = true;
          button.style.display = 'none';

        }
      });
    };
    
    // Führe die Funktion initial aus
    removeOnboardingDialogs();
    
    // Und mehrmals mit Verzögerung (falls der Dialog verzögert geladen wird)
    const timer1 = setTimeout(removeOnboardingDialogs, 500);
    const timer2 = setTimeout(removeOnboardingDialogs, 1000);
    const timer3 = setTimeout(removeOnboardingDialogs, 2000);
    
    // Beobachter für DOM-Änderungen einrichten
    // Höchstens einmal pro Bildaufbau prüfen (vorher: pro Änderung alle Buttons durchsucht,
    // das bremste lange Listen auf dem Handy)
    let geplant = false;
    const observer = new MutationObserver((mutations) => {
      if (geplant || !mutations.some(m => m.addedNodes.length > 0)) return;
      geplant = true;
      requestAnimationFrame(() => {
        geplant = false;
        removeOnboardingDialogs();
      });
    });
    
    // Beobachter starten
    observer.observe(document.body, { childList: true, subtree: true });
    
    // Aufräumen
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {





    if (authLoading || loadingAppPermissions) {

      setCombinedLoading(true);
      // Don't set errors or permissions yet if still loading upstream
      return;
    }
    setCombinedLoading(false);

    if (!user) {
      // This should ideally be handled by AuthProvider, but as a safeguard
      // No user, redirecting to login
      router.push('/login'); // Consider if this redirect is still needed or handled by AuthProvider
      return;
    }
    
    // Super-Admin can access verein layout if they have club roles
    if (user.email === ADMIN_EMAIL && !userAppPermissions?.clubRoles) {
      // Super-Admin without club roles, redirecting to /admin/dashboard
      router.push('/admin');
      return; 
    }

    // Handle errors from AuthProvider first
    if (authProviderPermissionError) {
      // Error from AuthProvider
      setDerivedPermissionError(authProviderPermissionError);
      setUserPermissionForContext(null);
      setAssignedClubIdArray([]);
      return;
    }

    if (!userAppPermissions) {
      // No userAppPermissions document found
      setDerivedPermissionError("Keine Berechtigungen für diesen Benutzer in Firestore gefunden. Bitte kontaktiere den Administrator.");
      setUserPermissionForContext(null);
      setAssignedClubIdArray([]);
    } else {
      const { role } = userAppPermissions;

      // Direkte Prüfung für SPORTLEITER
      const isSportleiter = userAppPermissions.clubRoles && 
                           Object.values(userAppPermissions.clubRoles).includes('SPORTLEITER');
      const isVorstand = userAppPermissions.clubRoles && 
                        Object.values(userAppPermissions.clubRoles).includes('VORSTAND');
      const isMannschaftsfuehrer = userAppPermissions.clubRoles && 
                                  Object.values(userAppPermissions.clubRoles).includes('MANNSCHAFTSFUEHRER');
      const hasValidRole = isSportleiter || isVorstand || isMannschaftsfuehrer ||
                          role === 'vereinsvertreter' || role === 'mannschaftsfuehrer';
      
      if (hasValidRole) {
        // Multi-Verein-Support: zentrale, einheitliche Ableitung
        const clubIds = deriveUserClubIds(userAppPermissions);
          
        if (clubIds.length > 0) {

          setUserPermissionForContext(userAppPermissions as unknown as UserPermission);
          setAssignedClubIdArray(clubIds);
          
          // Multi-Verein: aktiver Verein kommt aus dem gemeinsamen ClubContext.
          // Ist noch kein gültiger aktiver Verein gesetzt, zur Club-Auswahl leiten.
          if (clubIds.length > 1) {
            const hasValidActive = currentClubId && clubIds.includes(currentClubId);
            // Erst entscheiden, wenn der ClubContext fertig geladen hat. Sonst ist der
            // aktive Verein nach einem Neuladen kurz 'leer' und der Nutzer würde
            // fälschlich zur Vereinsauswahl geschickt (und von dort wieder zurück).
            if (!hasValidActive && !clubLoading) {
              const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
              if (currentPath !== '/verein/club-selection') {
                if (typeof window !== 'undefined') {
                  window.location.href = '/verein/club-selection';
                }
                return;
              }
            }
          } else if (currentClubId !== clubIds[0]) {
            setCurrentClubId(clubIds[0]);
          }
          
          setDerivedPermissionError(null);
        } else {
          // Role is valid, but no valid clubs assigned
          setDerivedPermissionError("Benutzer hat Rolle, aber keinen gültigen Verein zugewiesen.");
          setUserPermissionForContext(userAppPermissions as unknown as UserPermission);
          setAssignedClubIdArray([]);
        }
      } else {
        // Role is not valid for Verein area or missing
        const roleInfo = role || (userAppPermissions.clubRoles ? Object.values(userAppPermissions.clubRoles).join(', ') : 'Keine Rollen gefunden');

        setDerivedPermissionError(`Benutzer hat keine gültige Rolle für den Vereinsbereich. Benötigt: SPORTLEITER, VORSTAND oder Legacy-Rollen. Aktuelle Rollen: ${roleInfo}`);
        setUserPermissionForContext(userAppPermissions as unknown as UserPermission); // Store for potential role display in error
        setAssignedClubIdArray([]);
      }
    }

  }, [user, authLoading, userAppPermissions, loadingAppPermissions, authProviderPermissionError, router, derivedPermissionError, currentClubId, setCurrentClubId, clubLoading]);

  const contextValue: VereinContextType = useMemo(() => ({
    userPermission: userPermissionForContext === false ? null : userPermissionForContext,
    loadingPermissions: combinedLoading,
    permissionError: derivedPermissionError,
    assignedClubId: assignedClubIdArray.length > 0 ? assignedClubIdArray[0] : null,
    currentClubId,
    switchClub: (clubId: string) => {
      if (assignedClubIdArray.includes(clubId)) {
        // Delegiert an den gemeinsamen ClubContext (persistiert selbst).
        setCurrentClubId(clubId);
      } else {
        logWarn('VereinLayout: clubId not in assignedClubIdArray:', clubId);
      }
    },
    assignedClubIdArray: assignedClubIdArray,
  }), [userPermissionForContext, combinedLoading, derivedPermissionError, assignedClubIdArray, currentClubId, setCurrentClubId]);





  if (combinedLoading) {
    return (
      <div className="flex min-h-screen">
        <aside className="w-60 bg-muted/40 p-4 border-r hidden md:block">
          <Skeleton className="h-8 w-3/4 mb-6" />
          <div className="space-y-2">{vereinNavItems.map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
        </aside>
        <main className="flex-1 p-8 flex justify-center items-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" /><p className="ml-3">Lade Benutzer- & Vereinsdaten...</p>
        </main>
      </div>
    );
  }

  if (derivedPermissionError) {
    return (
      <div className="flex min-h-[calc(100vh-theme(spacing.16))]">
        <aside className="w-60 bg-background border-r p-4 shadow-md hidden md:block">
          <div className="flex items-center space-x-2 mb-6"><Building className="h-7 w-7 text-destructive" /><h2 className="text-xl font-semibold text-destructive">Vereinsbereich</h2></div>
          <nav className="space-y-1"><Link href="/verein/dashboard" className={cn("flex items-center space-x-3 px-3 py-2.5 rounded-md text-sm font-medium", pathname === "/verein/dashboard" ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')}><LayoutDashboard className="h-5 w-5" /><span>Übersicht</span></Link></nav>
          <Separator className="my-6" />
          <Button variant="outline" onClick={() => router.push('/')} className="w-full mb-2"><ArrowLeft className="mr-2 h-4 w-4" /> Zur Startseite</Button>
          {user && <Button variant="outline" onClick={handleLogout} className="w-full text-destructive hover:text-destructive/80 hover:bg-destructive/10"><LogOut className="mr-2 h-4 w-4" /> Logout</Button>}
        </aside>
        <main className="flex-1 p-8 flex flex-col justify-center items-center text-center">
          <Card className="w-full max-w-lg border-amber-500 bg-amber-50/50">
            <CardHeader><CardTitle className="text-amber-700 flex items-center gap-2"><ShieldAlert className="h-6 w-6" /> Zugriffsproblem im Vereinsbereich</CardTitle></CardHeader>
            <CardContent>
              <p>{derivedPermissionError}</p>
              {appPermissionsNetworkError ? (
                <Button onClick={() => reloadAppPermissions?.()} className="mt-4">Erneut versuchen</Button>
              ) : (
                <p className="text-sm mt-2">Bitte kontaktiere den Administrator, um diese Zuweisung vorzunehmen oder zu korrigieren.</p>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }
  
  // Fallback, if userPermissionForContext is still false after loading (should ideally be caught by derivedPermissionError)
  if (userPermissionForContext === false) { 
     // Rendering fallback because userPermissionForContext is still 'false' after loading
      return (
          <div className="flex min-h-[calc(100vh-theme(spacing.16))]">
             <main className="flex-1 p-8 flex justify-center items-center">
                <Card className="border-red-500 bg-red-50/50">
                    <CardHeader><CardTitle className="text-red-700">Berechtigungsprüfung läuft oder unvollständig</CardTitle></CardHeader>
                    <CardContent>
                        <p>Die spezifischen Berechtigungen für den Vereinsbereich konnten nicht final festgestellt werden.</p>
                    </CardContent>
                </Card>
            </main>
        </div>
      );
  }
  
  return (
    <VereinContext.Provider value={contextValue}>
      <div className="p-3 sm:p-6 lg:p-8 bg-muted/20">
        {/* Passwort-Änderungsdialog (nicht als Aufforderung) */}
        {user && <PasswordChangePrompt />}
        {/* Club-Switcher global: erscheint auf allen Vereinsseiten, aber nur
            für Nutzer mit mehreren Vereinen (ClubSwitcher rendert sonst null). */}
        <div className="mb-4">
          <ClubSwitcher />
        </div>
        {children}
      </div>
    </VereinContext.Provider>
  );
}
