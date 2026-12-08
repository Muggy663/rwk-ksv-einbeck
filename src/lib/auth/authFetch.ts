// src/lib/auth/authFetch.ts
// Kleiner Client-Helper: fetch mit automatischem Firebase-ID-Token im Authorization-Header.
// Für Aufrufe an abgesicherte API-Routen (z.B. /api/shooters, /api/members, /api/km/*).

import type { User } from 'firebase/auth';

/**
 * Liefert den aktuell angemeldeten Nutzer. Wartet dabei kurz auf die
 * Firebase-Auth-Initialisierung, falls currentUser beim ersten Aufruf
 * (z.B. direkt nach dem Laden einer Seite) noch nicht gesetzt ist.
 * Sonst gingen Requests ohne Token raus → 401.
 */
async function getCurrentUserOrWait(): Promise<User | null> {
  const { auth } = await import('@/lib/firebase/config');
  if (auth.currentUser) return auth.currentUser;

  return new Promise<User | null>((resolve) => {
    const timeout = setTimeout(() => {
      unsubscribe();
      resolve(auth.currentUser);
    }, 3000);
    const unsubscribe = auth.onAuthStateChanged((user) => {
      clearTimeout(timeout);
      unsubscribe();
      resolve(user);
    });
  });
}

export const AUTH_FETCH_STANDARD_ZEITLIMIT_MS = 20000;

/** Zusatzoption: timeoutMs (Standard 20000). 0 oder negativ = kein Zeitlimit. */
export type AuthFetchInit = RequestInit & { timeoutMs?: number };

export async function authFetch(input: string, init: AuthFetchInit = {}): Promise<Response> {
  const { timeoutMs = AUTH_FETCH_STANDARD_ZEITLIMIT_MS, signal: externesSignal, ...fetchInit } = init;
  const user = await getCurrentUserOrWait();
  const headers = new Headers(fetchInit.headers || {});
  if (user) {
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(timeoutMs > 0)) {
    return fetch(input, { ...fetchInit, headers, signal: externesSignal });
  }
  const controller = new AbortController();
  let zeitUeberschritten = false;
  const timer = setTimeout(() => {
    zeitUeberschritten = true;
    controller.abort();
  }, timeoutMs);
  const abbruchWeitergeben = () => controller.abort();
  if (externesSignal) {
    if (externesSignal.aborted) controller.abort();
    else externesSignal.addEventListener('abort', abbruchWeitergeben, { once: true });
  }
  try {
    return await fetch(input, { ...fetchInit, headers, signal: controller.signal });
  } catch (error) {
    if (zeitUeberschritten) {
      throw new Error(`Der Server antwortet nicht (Zeitlimit von ${Math.round(timeoutMs / 1000)} Sekunden überschritten). Bitte Verbindung prüfen und erneut versuchen.`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    externesSignal?.removeEventListener('abort', abbruchWeitergeben);
  }
}