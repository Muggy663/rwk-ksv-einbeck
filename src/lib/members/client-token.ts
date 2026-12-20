// Anmelde-Token für Aufrufe der Mitglieder-API (Browser).
export async function holeAuthToken(): Promise<string | null> {
  const { auth } = await import('@/lib/firebase/config');
  let user = auth.currentUser;
  if (!user) {
    // Kurz auf die Firebase-Anmeldung warten, falls die Seite gerade erst geladen wurde.
    user = await new Promise((resolve) => {
      const timeout = setTimeout(() => { unsubscribe(); resolve(auth.currentUser); }, 3000);
      const unsubscribe = auth.onAuthStateChanged((u) => {
        clearTimeout(timeout);
        unsubscribe();
        resolve(u);
      });
    });
  }
  if (!user) return null;
  return user.getIdToken();
}
