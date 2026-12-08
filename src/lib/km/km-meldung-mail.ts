// Sammel-Benachrichtigung an den RWK-Leiter über neue KM-Meldungen.
// Läuft nur auf dem Server (Resend direkt). Früher wurde pro Meldung eine Mail über
// /api/send-email versucht. Das ging vom Server aus nie raus (kein angemeldeter Nutzer, relative Adresse).

export interface KmMeldungMailEintrag {
  schuetzeName: string;
  vereinName: string;
  disziplinName: string;
  altersklasse: string | null;
  lmTeilnahme: boolean;
  vmErgebnis: number | null;
  anmerkung: string;
}

export const KM_MELDUNG_EMPFAENGER = 'rwk-leiter-ksve@gmx.de';

function zeitpunkt(d: Date): string {
  return d.toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

/** Betreff und Text der Sammel-Mail. Reine Funktion (testbar). */
export function baueKmMeldungMail(
  eintraege: KmMeldungMailEintrag[],
  gemeldeteVon: string,
  jahr: number | string,
  jetzt: Date = new Date()
): { betreff: string; text: string } {
  const vereine = Array.from(new Set(eintraege.map(e => e.vereinName).filter(Boolean)));
  const betreff = eintraege.length === 1
    ? `Neue KM-Meldung: ${eintraege[0].schuetzeName} - ${eintraege[0].disziplinName}`
    : `${eintraege.length} neue KM-Meldungen${vereine.length === 1 ? ` (${vereine[0]})` : ''}`;

  const sortiert = [...eintraege].sort((a, b) =>
    a.vereinName.localeCompare(b.vereinName, 'de') || a.schuetzeName.localeCompare(b.schuetzeName, 'de') || a.disziplinName.localeCompare(b.disziplinName, 'de'));
  const zeilen = sortiert.map(e => {
    const teile = [`• ${e.schuetzeName}`, e.disziplinName];
    if (e.altersklasse) teile.push(e.altersklasse);
    if (e.lmTeilnahme) teile.push('LM: ja');
    if (e.vmErgebnis !== null) teile.push(`VM: ${e.vmErgebnis} Ringe`);
    let zeile = teile.join(' | ');
    if (vereine.length > 1) zeile += ` (${e.vereinName})`;
    if (e.anmerkung) zeile += `\n    Anmerkung: ${e.anmerkung}`;
    return zeile;
  });

  const text = [
    `Neue KM-Meldungen ${jahr}${vereine.length === 1 ? ` – ${vereine[0]}` : ''}:`,
    '',
    ...zeilen,
    '',
    `Anzahl: ${eintraege.length}`,
    `Gemeldet von: ${gemeldeteVon}`,
    `Zeitpunkt: ${zeitpunkt(jetzt)}`,
    '',
    'Die Meldungen sind im KM-System gespeichert.',
    '',
    'Bitte antworten Sie NICHT auf diese E-Mail.',
    `Bei Fragen oder Rückmeldungen schreiben Sie an: ${KM_MELDUNG_EMPFAENGER}`,
  ].join('\n');
  return { betreff, text };
}
