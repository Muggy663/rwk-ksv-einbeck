"use client";
// Globaler Schneefall in der Winterzeit (1.12.–6.1.), abschaltbar und bei "weniger Bewegung" aus.
import { Snowfall } from '@/components/ui/snowfall';
import { useWinterzeit } from './useWinterzeit';

export function Winterzauber() {
  const { phase, schneeAn, ruhig } = useWinterzeit();
  if (!phase || !schneeAn || ruhig) return null;
  return <Snowfall />;
}
