// Handover photos are taken live, not picked from the gallery: the file must be fresh from the
// camera. When and where each one was taken is saved with it (booking_media.taken_at / lat /
// lon / accuracy_m) for the staff; the users never see it on the photo or under it.
import type { Stamp } from './handover-media';

/** A camera file is written the moment it is taken; an older file came from the gallery. */
export const isFresh = (f: File) => Date.now() - f.lastModified < 10 * 60e3;

/** Where the device is now, or null when it refuses or takes too long. */
export function devicePlace(): Promise<{ lat: number; lon: number; accuracy: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise(res => navigator.geolocation.getCurrentPosition(
    p => res({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
    () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60e3 }));
}

export async function makeStamp(f: File): Promise<Stamp> {
  const place = await devicePlace();
  return { taken_at: new Date(f.lastModified || Date.now()).toISOString(), lat: place?.lat ?? null, lon: place?.lon ?? null, accuracy_m: place ? Math.round(place.accuracy) : null };
}

/** The photo as a JPEG of at most 1600 px (small enough to upload from a car park). */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.86));
  } finally { URL.revokeObjectURL(url); }
}
