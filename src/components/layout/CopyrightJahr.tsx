"use client";
// Jahreszahl im Footer: wird im Browser bestimmt, damit sie am 1. Januar umspringt,
// auch wenn die Seite vorher (beim Deploy) mit dem alten Jahr erstellt wurde.
import { useEffect, useState } from 'react';

const STARTJAHR = 2025;

export function CopyrightJahr({ serverJahr }: { serverJahr: number }) {
  const [jahr, setJahr] = useState(serverJahr);
  useEffect(() => {
    const aktuell = new Date().getFullYear();
    if (aktuell !== jahr) setJahr(aktuell);
  }, [jahr]);
  return <>{STARTJAHR}{jahr > STARTJAHR ? `-${jahr}` : ''}</>;
}
