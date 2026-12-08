import { describe, it, expect } from 'vitest';
import { istHeic, jpegName, bildFuerUpload } from './bild-fuer-upload';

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

  it('lässt JPEG/PNG unverändert', async () => {
    const f = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    expect(await bildFuerUpload(f)).toBe(f);
  });
});
