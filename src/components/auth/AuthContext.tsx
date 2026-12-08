// src/components/auth/AuthContext.tsx
"use client";
import { createContext, useContext } from 'react';

export interface FirebaseUser {
  uid: string;
  email: string;
  displayName?: string;
  emailVerified: boolean;
}

export interface UserPermission {
  uid: string;
  email: string;
  displayName?: string;
  role: 'vereinsvertreter' | 'mannschaftsfuehrer' | 'vereinsvorstand' | 'superadmin' | null;
  roles?: string[]; // Multi-Role-System: ['vereinsvertreter', 'km_access', 'vereinssoftware']
  clubId: string | null;
  clubIds?: string[]; // Für mehrere Vereine
  representedClubs?: string[]; // Für KM-Zugang
  // 3-Ebenen-Rollenstruktur (wird in Firestore gespeichert)
  platformRole?: string;
  kvRoles?: Record<string, string>;
  clubRoles?: Record<string, string>;
  vereinssoftwareLicense?: boolean | string | number; // Kaufprodukt-Lizenzflag
}

export interface AuthContextType {
  user: FirebaseUser | null;
  loading: boolean;
  error: Error | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword?: (oldPassword: string, newPassword: string) => Promise<void>;
  userAppPermissions: UserPermission | null;
  loadingAppPermissions: boolean;
  appPermissionsError: string | null;
  resetInactivityTimer?: () => void;
  /** @deprecated Restzeit kommt aus useInaktivitaetsRestzeit(), damit nicht die ganze App jede Sekunde neu rendert */
  timeLeft?: number;
  /** Berechtigungen erneut laden (z. B. nach Verbindungsproblem) */
  reloadAppPermissions?: () => void;
  /** true, wenn die Berechtigungen wegen eines Verbindungsproblems nicht geladen werden konnten */
  appPermissionsNetworkError?: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuthContext = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  return context;
};

/** Restzeit bis zur automatischen Abmeldung in Sekunden (eigener Kontext, ändert sich jede Sekunde). */
export const InaktivitaetsContext = createContext<number>(10 * 60);
export const useInaktivitaetsRestzeit = (): number => useContext(InaktivitaetsContext);
