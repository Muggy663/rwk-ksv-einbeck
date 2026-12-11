// HEIC/HEIF-Fotos (iPhone-Standard, z. B. aus der Dateien-App) in JPEG umwandeln.
// Die Bild-Erkennung auf dem Server nimmt nur JPEG, PNG und WebP an.
// Safari kann HEIC selbst anzeigen und daher über ein Canvas umwandeln; andere Browser meist nicht.

export function istHeic(datei: Pick<File, 'type' | 'name'>): boolean {
  const typ = (datei.type || '').toLowerCase();
  if (typ === 'image/heic' || typ === 'image/heif' || typ === 'image/heic-sequence' || typ === 'image/heif-sequence') return true;
  return /\.(heic|heif)$/i.test(datei.name || '');
}

export const MAX_KANTE = 4096;

/** Verkleinert proportional, sodass die lange Seite höchstens MAX_KANTE Pixel hat. */
export function zielGroesse(breite: number, hoehe: number, max: number = MAX_KANTE): { breite: number; hoehe: number } {
  const lang = Math.max(breite, hoehe);
  if (lang <= max || lang === 0) return { breite, hoehe };
  const f = max / lang;
  return { breite: Math.round(breite * f), hoehe: Math.round(hoehe * f) };
}

export function jpegName(name: string): string {
  const basis = (name || 'bild').replace(/\.[^./\\]+$/, '');
  return `${basis}.jpg`;
}

async function ladeBild(datei: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  // Zuerst <img>: berücksichtigt die Drehung aus den Foto-Daten (EXIF) zuverlässig, auch in
  // älteren Safari-Versionen. createImageBitmap ignorierte sie dort teils (Foto käme gedreht an).
  const url = URL.createObjectURL(datei);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Bild konnte nicht gelesen werden'));
      img.src = url;
    });
  } catch (fehler) {
    if (typeof createImageBitmap === 'function') {
      return await createImageBitmap(datei, { imageOrientation: 'from-image' });
    }
    throw fehler;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/**
 * Gibt die Datei unverändert zurück, außer sie ist HEIC/HEIF: dann als JPEG.
 * Wirft einen verständlichen Fehler, wenn der Browser HEIC nicht lesen kann.
 */
export async function bildFuerUpload(datei: File, qualitaet = 0.9, optionen: { maxKante?: number } = {}): Promise<File> {
  const heic = istHeic(datei);
  // Ohne maxKante: nur HEIC umwandeln. Mit maxKante: jedes Foto über dieser Größe verkleinern
  // (iPhone-Fotos haben 12-48 MP; als Ganzes geladen und hochgeladen ist das langsam und kann
  // den Safari-Tab wegen Speichermangels abstürzen lassen).
  if (!heic && !optionen.maxKante) return datei;
  let bild: CanvasImageSource & { width: number; height: number };
  try {
    bild = await ladeBild(datei);
  } catch {
    if (!heic) return datei; // nicht lesbar: unverändert hochladen, der Server entscheidet
    throw new Error('Das Foto ist im HEIC-Format und kann in diesem Browser nicht umgewandelt werden. Bitte als JPEG speichern oder direkt mit der Kamera aufnehmen.');
  }
  const max = Math.min(optionen.maxKante ?? MAX_KANTE, MAX_KANTE);
  if (!heic && Math.max(bild.width, bild.height) <= max) {
    if ('close' in bild && typeof (bild as ImageBitmap).close === 'function') (bild as ImageBitmap).close();
    return datei; // klein genug
  }
  // iOS begrenzt die Canvas-Fläche (rund 16 Megapixel); 48-MP-Fotos würden leer bleiben.
  // Für die Bilderkennung reichen 4096 Pixel an der langen Seite.
  const { breite, hoehe } = zielGroesse(bild.width, bild.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = breite;
  canvas.height = hoehe;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Das Foto konnte nicht umgewandelt werden.');
  ctx.drawImage(bild, 0, 0, breite, hoehe);
  if ('close' in bild && typeof (bild as ImageBitmap).close === 'function') (bild as ImageBitmap).close();
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', qualitaet));
  if (!blob) throw new Error('Das Foto konnte nicht umgewandelt werden.');
  return new File([blob], jpegName(datei.name), { type: 'image/jpeg', lastModified: Date.now() });
}
