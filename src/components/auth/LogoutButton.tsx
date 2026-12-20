"use client";

import { logError } from '@/lib/utils/secure-logger';
import { Button } from '@/components/ui/button';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';

interface LogoutButtonProps {
  className?: string;
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  /** Nicht mehr nötig: Abmelden leitet selbst zur Anmeldeseite (Prop bleibt, damit bestehende Aufrufe gültig sind). */
  redirectTo?: string;
}

export function LogoutButton({ 
  className = "w-full text-destructive hover:text-destructive/80 hover:bg-destructive/10", 
  variant = "outline",
}: LogoutButtonProps) {
  const { signOut } = useAuth();
  
  const handleLogout = async () => {
    try {
      // signOut zeigt die Bestätigung und leitet selbst zur Anmeldeseite weiter
      await signOut();
    } catch (error) {
      logError("Logout error:", error);
    }
  };
  
  return (
    <Button variant={variant} onClick={handleLogout} className={className}>
      <LogOut className="mr-2 h-4 w-4" /> Logout
    </Button>
  );
}
