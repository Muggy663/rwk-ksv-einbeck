// src/hooks/useKMAuth.ts
import { useAuthContext } from '@/components/auth/AuthContext';
import { kmVereineFuerNutzer } from '@/lib/km/meldung-rechte';

export function useKMAuth() {
  const { user, loading: authLoading, userAppPermissions, loadingAppPermissions } = useAuthContext();
  // Erst fertig, wenn auch die Berechtigungen geladen sind. Sonst gilt man beim Neuladen kurz
  // als "ohne Recht" und wird z. B. aus dem KM-Orga-Bereich auf die Startseite geschickt.
  const loading = authLoading || (!!user && loadingAppPermissions);

  const clubRoles = (userAppPermissions as any)?.clubRoles || {};
  const kvRoles = (userAppPermissions as any)?.kvRoles || {};
  // KV-Rolle kann als Einzelfeld (kvRole) ODER als Map (kvRoles) vorliegen.
  // Beide Varianten berücksichtigen, damit Bestandsnutzer mit nur kvRole
  // (z. B. reine KM-Organisatoren) korrekt erkannt werden.
  const kvRoleSingle = (userAppPermissions as any)?.kvRole;
  const kvRoleValues = [...Object.values(kvRoles), ...(kvRoleSingle ? [kvRoleSingle] : [])];
  const platformRole = (userAppPermissions as any)?.platformRole;

  const isSportleiter = Object.values(clubRoles).includes('SPORTLEITER');
  const isKVWettkampfleiter = kvRoleValues.includes('KV_WETTKAMPFLEITER');
  const isKVKmOrga = kvRoleValues.includes('KV_KM_ORGA') || kvRoleValues.includes('KM_ORGANISATOR');

  // KM-Zugang ist auf drei Gruppen beschränkt: Admin/Superadmin, KM-Orga
  // (Kreis-Wettkampfleiter / KM-Organisator) und Sportleiter des Vereins.
  // WICHTIG: Hier stand früher ein abschließendes „|| true", wodurch JEDER
  // eingeloggte Nutzer Zugang bekam und alle Rollenprüfungen wirkungslos waren.
  // Vorstand, einfache Vereinsvertreter und Mannschaftsführer haben KEINEN
  // KM-Zugang.
  const hasKMAccess = Boolean(
    !authLoading && user && (
      platformRole === 'SUPER_ADMIN' ||
      userAppPermissions?.role === 'superadmin' ||
      (userAppPermissions?.role as any) === 'admin' ||
      isKVWettkampfleiter ||
      isKVKmOrga ||
      (userAppPermissions?.role as any) === 'km_organisator' ||
      isSportleiter
    )
  );

  const userRole = platformRole === 'SUPER_ADMIN' ? 'admin' :
                   userAppPermissions?.role === 'superadmin' ? 'admin' :
                   (userAppPermissions?.role as any) === 'admin' ? 'admin' :
                   isKVWettkampfleiter ? 'km_organisator' :
                   isKVKmOrga ? 'km_organisator' :
                   (userAppPermissions?.role as any) === 'km_organisator' ? 'km_organisator' :
                   isSportleiter ? 'verein' :
                   '';

  let userClubIds: string[] = [];
  if (userRole !== 'admin' && userRole !== 'km_organisator') {
    // Zentrale, einheitliche Vereins-Ableitung.
    userClubIds = kmVereineFuerNutzer(userAppPermissions);
  }

  return {
    hasKMAccess,
    isActive: hasKMAccess,
    loading,
    userClubIds,
    userRole,
    isKMAdmin: userRole === 'admin',
    isKMOrganisator: isKVWettkampfleiter || isKVKmOrga || userRole === 'km_organisator',
    hasFullAccess: userRole === 'admin' || isKVWettkampfleiter || userRole === 'km_organisator',
    userPermission: {
      role: userRole,
      clubIds: userClubIds
    }
  };
}
