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
export async function shareOrDownloadBlob(
  blob: Blob,
  filename: string,
  mimeType: string = blob.type || 'application/octet-stream',
): Promise<'shared' | 'downloaded'> {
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
  return browserDownload(blob, filename, mimeType);
}

/**
 * Web-Weg ohne Capacitor: auf dem iPhone als Homescreen-App über das Teilen-Menü,
 * sonst klassischer Download über ein <a download>.
 */
export async function browserDownload(
  blob: Blob,
  filename: string,
  mimeType: string = blob.type || 'application/octet-stream',
): Promise<'shared' | 'downloaded'> {
  if (istIosHomescreenApp() && typeof File !== 'undefined' && navigator.canShare && navigator.share) {
    const datei = new File([blob], filename, { type: mimeType });
    if (navigator.canShare({ files: [datei] })) {
      try {
        await navigator.share({ files: [datei], title: filename });
        return 'shared';
      } catch (error) {
        // Nutzer hat das Teilen-Menü geschlossen: kein Ersatz-Download hinterher
        if ((error as DOMException)?.name === 'AbortError') return 'shared';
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
