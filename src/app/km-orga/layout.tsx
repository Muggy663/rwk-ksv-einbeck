"use client";

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Trophy, Users, ListChecks, Target
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useKMAuth } from '@/hooks/useKMAuth';
import { loginUrlMitRueckkehr } from '@/lib/auth/login-redirect';

export const kmOrgaNavItems = [
  { href: '/km-orga', label: 'KM-Dashboard', icon: Trophy },
  { href: '/km-orga/meldungen', label: 'Meldungen verwalten', icon: ListChecks },
  { href: '/mitglieder', label: 'Mitglieder verwalten', icon: Users },
  { href: '/km-orga/mannschaften', label: 'Mannschaften verwalten', icon: Target },
];

export default function KMOrgaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, loading, appPermissionsNetworkError, appPermissionsError, reloadAppPermissions } = useAuth();
  const { hasKMAccess, userRole, loading: kmLoading } = useKMAuth();

  const isAdmin = user?.email === 'admin@rwk-einbeck.de';
  const hasAccess = isAdmin || (userRole === 'km_organisator' && hasKMAccess);

  useEffect(() => {
    if (!loading && !kmLoading) {
      if (!user) {
        router.push(loginUrlMitRueckkehr(window.location.pathname + window.location.search));
      } else if (!hasAccess && !appPermissionsNetworkError) {
        // Bei Verbindungsproblemen NICHT wegschicken, sondern unten eine Meldung zeigen
        router.push('/');
      }
    }
  }, [loading, kmLoading, user, hasAccess, appPermissionsNetworkError, router]);

  if (!loading && !kmLoading && user && appPermissionsNetworkError) {
    return (
      <div className="mx-auto mt-10 max-w-lg rounded-lg border border-amber-400 bg-amber-50 p-6 text-amber-900">
        <p className="font-semibold">Berechtigungen konnten nicht geladen werden</p>
        <p className="mt-2 text-sm">{appPermissionsError}</p>
        <button
          type="button"
          onClick={() => reloadAppPermissions?.()}
          className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Erneut versuchen
        </button>
      </div>
    );
  }

  if (loading || kmLoading || (!user) || (!hasAccess && !loading && !kmLoading)) {
    return null;
  }

  return (
    <div className="p-6 lg:p-8 bg-muted/20">
      <div className="lg:hidden mb-4 flex justify-between items-center">
        <h2 className="text-xl font-semibold text-blue-600">KM-Organisation</h2>
      </div>
      {children}
    </div>
  );
}
