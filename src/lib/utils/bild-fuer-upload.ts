// HEIC/HEIF-Fotos (iPhone-Standard, z. B. aus der Dateien-App) in JPEG umwandeln.
// Die Bild-Erkennung auf dem Server nimmt nur JPEG, PNG und WebP an.
// Safari kann HEIC selbst anzeigen und daher über ein Canvas umwandeln; andere Browser meist nicht.

export function istHeic(datei: Pick<File, 'type' | 'name'>): boolean {
  const typ = (datei.type || '').toLowerCase();
  if (typ === 'image/heic' || typ === 'image/heif' || typ === 'image/heic-sequence' || typ === 'image/heif-sequence') return true;
  return /\.(heic|heif)$/i.test(datei.name || '');
}

export function jpegName(name: string): string {
  const basis = (name || 'bild').replace(/\.[^./\\]+$/, '');
  return `${basis}.jpg`;
}

async function ladeBild(datei: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(datei);
    } catch {
      // weiter mit <img>
    }
  }
  const url = URL.createObjectURL(datei);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Bild konnte nicht gelesen werden'));
      img.src = url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/**
 * Gibt die Datei unverändert zurück, außer sie ist HEIC/HEIF: dann als JPEG.
 * Wirft einen verständlichen Fehler, wenn der Browser HEIC nicht lesen kann.
 */
export async function bildFuerUpload(datei: File, qualitaet = 0.9): Promise<File> {
  if (!istHeic(datei)) return datei;
  let bild: CanvasImageSource & { width: number; height: number };
  try {
    bild = await ladeBild(datei);
  } catch {
    throw new Error('Das Foto ist im HEIC-Format und kann in diesem Browser nicht umgewandelt werden. Bitte als JPEG speichern oder direkt mit der Kamera aufnehmen.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = bild.width;
  canvas.height = bild.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Das Foto konnte nicht umgewandelt werden.');
  ctx.drawImage(bild, 0, 0);
  if ('close' in bild && typeof (bild as ImageBitmap).close === 'function') (bild as ImageBitmap).close();
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', qualitaet));
  if (!blob) throw new Error('Das Foto konnte nicht umgewandelt werden.');
  return new File([blob], jpegName(datei.name), { type: 'image/jpeg', lastModified: Date.now() });
}
