// Handover photos taken before 2026-12-06 18:16 UTC carry a dark band along the bottom with the
// time and place drawn into the pixels (users must never see those). The band cannot be edited
// out of the stored file, so when such a photo is shown it is cut off the picture here.
// Newer photos have no band and are shown as they are.
export const STAMP_UNTIL = Date.parse('2026-12-06T18:16:00Z');

export const hasOldStamp = (uploadedAt?: string | null) => !!uploadedAt && Date.parse(uploadedAt) < STAMP_UNTIL;

/** The band's height as lib/live-photo.ts used to draw it: 2.1 x the text size (width / 40, at least 14). */
const bandHeight = (width: number) => Math.round(Math.max(14, Math.round(width / 40)) * 2.1);

/** A link to the photo without its band. Falls back to the original link if it cannot be read. */
export async function withoutStamp(url: string): Promise<string> {
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const w = img.naturalWidth, h = img.naturalHeight - bandHeight(img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h, 0, 0, w, h);
    const blob = await new Promise<Blob | null>(res => c.toBlob(res, 'image/jpeg', 0.9));
    return blob ? URL.createObjectURL(blob) : url;
  } catch { return url; }
}
