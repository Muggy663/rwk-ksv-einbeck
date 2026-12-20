// src/lib/km/abgeschaltet.ts
// Abgeschaltete Funktionen (reversibel): Die Routen antworten nur noch mit Status 410.
// Wieder einschalten: die alte Implementierung aus der Git-Historie der jeweiligen route.ts holen.
import { NextResponse } from 'next/server';

export const KM_ERGEBNISSE_ABGESCHALTET_TEXT =
  'Das Eintragen und Importieren von KM-Ergebnissen ist abgeschaltet. Das Ergebnis der Vereinsmeisterschaft (VM) trägst du beim Melden ein.';
export const DAVID21_ABGESCHALTET_TEXT = 'David21 ist abgeschaltet.';

function antwort410(text: string): NextResponse {
  return NextResponse.json({ success: false, error: text }, { status: 410 });
}

export function kmErgebnisseAbgeschaltet(): NextResponse {
  return antwort410(KM_ERGEBNISSE_ABGESCHALTET_TEXT);
}

export function david21Abgeschaltet(): NextResponse {
  return antwort410(DAVID21_ABGESCHALTET_TEXT);
}
