// src/components/layout/Header.tsx
"use client";
import Link from 'next/link';
import { useAuth } from '@/hooks/use-auth';
import { ThemeToggle } from '@/components/ThemeToggle';

import { Button } from '@/components/ui/button';
import { LogOut, LogIn } from 'lucide-react';
import { MobileBurgerMenu } from '@/components/mobile/MobileBurgerMenu';
import { InactivityTimer } from '@/components/auth/InactivityTimer';
import { Lichterkette } from '@/components/winter/Lichterkette';
import { WinterSchalter } from '@/components/winter/WinterSchalter';

export function Header() {
  const { user, signOut } = useAuth();
  
  // Hinweis: Ein früherer MutationObserver erzwang bei JEDER DOM-Änderung die Sichtbarkeit
  // des Headers. Das erledigen die CSS-Regeln in globals.css; der Beobachter bremste nur.
  
  return (
    <header id="app-header" className="glass-header sticky top-0 z-40 w-full">
      <Lichterkette />
      <div className="container mx-auto flex h-16 items-center justify-between px-2 sm:px-4 lg:px-6 max-w-7xl overflow-hidden">
        <div className="flex-1"></div>
        
        <div className="flex items-center space-x-1 sm:space-x-2 flex-shrink-0 ml-auto">
          <WinterSchalter />
          <ThemeToggle />
          
          {user ? (
            <>
              <div className="hidden md:block">
                <InactivityTimer />
              </div>
              <span className="text-sm text-muted-foreground hidden md:block truncate max-w-32">
                {user.displayName || user.email}
              </span>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={signOut}
                aria-label="Abmelden"
                className="flex flex-shrink-0 items-center gap-1.5 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold"
              >
                <LogOut className="h-4 w-4" />
                <span>Abmelden</span>
              </Button>
            </>
          ) : (
            <Link href="/login" aria-label="Anmelden">
              <Button
                variant="outline"
                size="sm"
                className="flex flex-shrink-0 items-center gap-1.5 border-primary/60 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold !text-primary"
              >
                <LogIn className="h-4 w-4" />
                <span>Anmelden</span>
              </Button>
            </Link>
          )}
          
          {/* Mobile Burger Menu */}
          <div className="lg:hidden">
            <MobileBurgerMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
