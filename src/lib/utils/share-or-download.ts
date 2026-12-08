import { logError } from '@/lib/utils/secure-logger';

/**
 * Stellt eine erzeugte Datei (Blob) bereit – plattformgerecht:
 *  - Native App (Capacitor): über das Share-Plugin teilen (Datei als
 *    Base64-data-URL). Ein <a download> funktioniert in der WebView NICHT.
 *  - iPhone/iPad als Homescreen-App: Teilen-Menü (Web Share mit Datei). Ein <a download>
 *    öffnet dort eine Vorschau ohne Zurück-Knopf bzw. tut gar nichts.
 *  - Browser: klassischer Download über ein <a download>-Element.
 *
 * Damit lassen sich PDF-/CSV-Exporte überall nutzen, ohne mobile Geräte
 * pauschal auszusperren.
 *
 * @returns 'shared' | 'downloaded' – wie die Datei bereitgestellt wurde.
 */
export function shareOrDownloadBlob(
  blob: Blob,
  filename: string,
  mimeType: string = blob.type || 'application/octet-stream',
): Promise<'shared' | 'downloaded'> {
  return nacheinander(() => bereitstellen(blob, filename, mimeType));
}

// Mehrere Dateien direkt hintereinander (z. B. Urkunden in einer Schleife): Teilen-Menüs dürfen
// nicht gleichzeitig offen sein, sonst scheitern alle außer dem ersten. Daher nacheinander.
let kette: Promise<unknown> = Promise.resolve();
function nacheinander<T>(fn: () => Promise<T>): Promise<T> {
  const lauf = kette.then(fn, fn);
  kette = lauf.catch(() => undefined);
  return lauf;
}

async function bereitstellen(blob: Blob, filename: string, mimeType: string): Promise<'shared' | 'downloaded'> {
  const isNativeApp =
    typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.();

  if (isNativeApp) {
    try {
      const { Share } = await import('@capacitor/share');
      const base64 = await blobToBase64(blob);
      await Share.share({
        title: filename,
        url: `data:${mimeType};base64,${base64}`,
        dialogTitle: filename,
      });
      return 'shared';
    } catch (error) {
      logError('Teilen in der App fehlgeschlagen, versuche Download-Fallback:', error);
      // Fällt unten auf den Web-Weg zurück.
    }
  }
  return webBereitstellen(blob, filename, mimeType);
}

/**
 * Web-Weg ohne Capacitor: auf dem iPhone als Homescreen-App über das Teilen-Menü,
 * sonst klassischer Download über ein <a download>.
 */
export function browserDownload(
  blob: Blob,
  filename: string,
  mimeType: string = blob.type || 'application/octet-stream',
): Promise<'shared' | 'downloaded'> {
  return nacheinander(() => webBereitstellen(blob, filename, mimeType));
}

async function webBereitstellen(blob: Blob, filename: string, mimeType: string): Promise<'shared' | 'downloaded'> {
  if (istIosHomescreenApp() && typeof File !== 'undefined' && navigator.canShare && navigator.share) {
    const datei = new File([blob], filename, { type: mimeType });
    if (navigator.canShare({ files: [datei] })) {
      // Das Teilen-Menü braucht einen frischen Fingertipp. Nach längerer Erzeugung (PDF, Bilder)
      // ist der verbraucht: dann einen Knopf zum Antippen anbieten statt still zu scheitern.
      const aktiv = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive;
      if (aktiv === false) return teilenPerKnopf(datei);
      try {
        await navigator.share({ files: [datei], title: filename });
        return 'shared';
      } catch (error) {
        const name = (error as DOMException)?.name;
        // Nutzer hat das Teilen-Menü geschlossen: kein Ersatz-Download hinterher
        if (name === 'AbortError') return 'shared';
        if (name === 'NotAllowedError') return teilenPerKnopf(datei);
        logError('Teilen auf dem iPhone fehlgeschlagen, versuche Download-Fallback:', error);
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

/** Zeigt unten einen Knopf „Datei teilen“; erst der Fingertipp öffnet das Teilen-Menü. */
function teilenPerKnopf(datei: File): Promise<'shared' | 'downloaded'> {
  return new Promise(resolve => {
    const leiste = document.createElement('div');
    leiste.setAttribute('role', 'dialog');
    leiste.setAttribute('aria-label', 'Datei bereit');
    leiste.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);z-index:100003;display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:12px;background:#111827;color:#fff;font:15px/1.3 system-ui,-apple-system,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)';
    const text = document.createElement('span');
    text.textContent = `Datei bereit: ${datei.name}`;
    text.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    const teilen = document.createElement('button');
    teilen.type = 'button';
    teilen.textContent = 'Teilen / Sichern';
    teilen.style.cssText = 'padding:8px 12px;border-radius:8px;border:0;background:#2563eb;color:#fff;font:inherit;font-weight:600';
    const zu = document.createElement('button');
    zu.type = 'button';
    zu.textContent = '✕';
    zu.setAttribute('aria-label', 'Schließen');
    zu.style.cssText = 'padding:8px 10px;border-radius:8px;border:0;background:transparent;color:#fff;font:inherit';
    let fertig = false;
    const ende = (ergebnis: 'shared' | 'downloaded') => {
      if (fertig) return;
      fertig = true;
      clearTimeout(zeit);
      window.removeEventListener('popstate', beiWechsel);
      window.removeEventListener('pagehide', beiWechsel);
      leiste.remove();
      resolve(ergebnis);
    };
    const zeit = setTimeout(() => ende('downloaded'), 120_000);
    // Seitenwechsel (Zurück, Link): Leiste gehört zur alten Seite, Warteschlange freigeben
    const beiWechsel = () => ende('downloaded');
    window.addEventListener('popstate', beiWechsel, { once: true });
    window.addEventListener('pagehide', beiWechsel, { once: true });
    teilen.onclick = async () => {
      try {
        await navigator.share({ files: [datei], title: datei.name });
      } catch (error) {
        if ((error as DOMException)?.name !== 'AbortError') logError('Teilen auf dem iPhone fehlgeschlagen:', error);
      }
      ende('shared');
    };
    zu.onclick = () => ende('downloaded');
    leiste.append(text, teilen, zu);
    document.body.appendChild(leiste);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(',')[1] || '');
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/** iPhone/iPad, vom Homescreen gestartet (nicht im Safari-Tab). */
export function istIosHomescreenApp(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios) return false;
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
    || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

/** jsPDF-Dokument plattformgerecht speichern (statt doc.save). */
export function speicherePdf(doc: { output(type: 'blob'): Blob }, filename: string): Promise<'shared' | 'downloaded'> {
  return shareOrDownloadBlob(doc.output('blob'), filename, 'application/pdf');
}

/** Excel-Datei plattformgerecht speichern (statt XLSX.writeFile). daten = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) */
export function speichereExcel(daten: ArrayBuffer | Uint8Array, filename: string): Promise<'shared' | 'downloaded'> {
  const typ = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  return shareOrDownloadBlob(new Blob([daten as BlobPart], { type: typ }), filename, typ);
}
