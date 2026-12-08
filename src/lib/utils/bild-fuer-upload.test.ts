import { describe, it, expect } from 'vitest';
import { istHeic, jpegName, bildFuerUpload, zielGroesse } from './bild-fuer-upload';

describe('bild-fuer-upload', () => {
  it('erkennt HEIC über Typ oder Dateiendung', () => {
    expect(istHeic({ type: 'image/heic', name: 'a' })).toBe(true);
    expect(istHeic({ type: 'image/heif', name: 'a' })).toBe(true);
    expect(istHeic({ type: '', name: 'IMG_0001.HEIC' })).toBe(true);
    expect(istHeic({ type: 'image/jpeg', name: 'IMG_0001.jpg' })).toBe(false);
    expect(istHeic({ type: 'image/png', name: 'x.png' })).toBe(false);
  });

  it('ersetzt die Endung durch .jpg', () => {
    expect(jpegName('IMG_0001.HEIC')).toBe('IMG_0001.jpg');
    expect(jpegName('foto')).toBe('foto.jpg');
    expect(jpegName('')).toBe('bild.jpg');
  });

  it('verkleinert große Fotos auf 4096 px an der langen Seite', () => {
    expect(zielGroesse(8064, 6048)).toEqual({ breite: 4096, hoehe: 3072 });
    expect(zielGroesse(3024, 4032)).toEqual({ breite: 3024, hoehe: 4032 });
    expect(zielGroesse(6048, 8064)).toEqual({ breite: 3072, hoehe: 4096 });
  });

  it('lässt JPEG/PNG unverändert', async () => {
    const f = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    expect(await bildFuerUpload(f)).toBe(f);
  });
});
