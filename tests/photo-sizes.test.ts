// Which file of an uploaded listing photo is asked for (lib/photo-sizes.ts). Old photos (no marker)
// must always come back unchanged.
import { describe, expect, it } from 'vitest';
import { photoVariantPaths, sizedPhoto } from '@/lib/photo-sizes';
import { itemPhotos } from '@/lib/photos';

describe('sizedPhoto', () => {
  const main = 'u1/5/0-ab12cd34.v.jpg';
  it('picks the smallest sharp size', () => {
    expect(sizedPhoto(main, 160)).toBe('u1/5/0-ab12cd34.v480.jpg');
    expect(sizedPhoto(main, 480)).toBe('u1/5/0-ab12cd34.v480.jpg');
    expect(sizedPhoto(main, 800)).toBe('u1/5/0-ab12cd34.v960.jpg');
    expect(sizedPhoto(main, 1100)).toBe(main);
  });
  it('leaves old photos alone', () => {
    expect(sizedPhoto('u1/5/0-ab12cd34.jpg', 160)).toBe('u1/5/0-ab12cd34.jpg');
    expect(photoVariantPaths('u1/5/0-ab12cd34.jpg')).toEqual([]);
  });
  it('lists the small files that belong to a photo', () => {
    expect(photoVariantPaths(main)).toEqual(['u1/5/0-ab12cd34.v480.jpg', 'u1/5/0-ab12cd34.v960.jpg']);
  });
  it('itemPhotos sizes owner photos', () => {
    expect(itemPhotos({ title: 'x', photos: ['https://h/a/b.v.jpg'] }, 400)).toEqual(['https://h/a/b.v480.jpg']);
  });
});
