import { kmErgebnisseAbgeschaltet } from '@/lib/km/abgeschaltet';

// Abgeschaltet: antwortet nur noch mit Status 410 (alte Logik steht in der Git-Historie).
export async function POST() {
  return kmErgebnisseAbgeschaltet();
}
