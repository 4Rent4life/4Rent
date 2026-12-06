// Handover photos are taken live, not picked from the gallery: the file must be fresh from the
// camera, and each photo gets a stamp drawn on it (date, time and place) plus the same facts
// saved with it (booking_media.taken_at / lat / lon / accuracy_m).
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

export const stampText = (s: Pick<Stamp, 'taken_at' | 'lat' | 'lon'>) => {
  const when = new Date(s.taken_at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return s.lat !== null && s.lon !== null ? `${when} · ${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}` : `${when} · מיקום לא זמין`;
};

/** The short line under a small photo: date and time, and whether the place was saved (the full
 *  coordinates are drawn on the photo itself). */
export const stampShort = (s: Pick<Stamp, 'taken_at' | 'lat' | 'lon'>) => {
  const when = new Date(s.taken_at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `${when} · ${s.lat !== null && s.lon !== null ? 'מיקום נשמר' : 'בלי מיקום'}`;
};

/** The photo, at most 1600 px, with a dark band at the bottom: "4Rent · <date time> · <place>". */
export async function stampImage(file: File, stamp: Stamp): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, c.width, c.height);
    const size = Math.max(14, Math.round(c.width / 40)), band = Math.round(size * 2.1);
    g.fillStyle = 'rgba(20,28,45,.72)';
    g.fillRect(0, c.height - band, c.width, band);
    g.fillStyle = '#fff';
    g.font = `600 ${size}px system-ui, sans-serif`;
    g.textBaseline = 'middle';
    g.direction = 'rtl';
    g.textAlign = 'right';
    g.fillText(`4Rent · ${stampText(stamp)}`, c.width - size * 0.8, c.height - band / 2);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.86));
  } finally { URL.revokeObjectURL(url); }
}
