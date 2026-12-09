'use client';
// Photos and videos picked in the browser (publish form, pickup day).

export const MAX_IMAGE_MB = 8;
export const MAX_VIDEO_MB = 50;
export const MEDIA_ACCEPT = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm';

// Photos are shrunk to at most 1600 px (JPEG) before upload: faster on phones, and
// well under the bucket's size limit. Videos are uploaded as they are.
export async function shrink(file: File): Promise<Blob> {
  return (await shrinkSet(file, [1600]))[0];
}

// The same photo at several widths (max side, JPEG), decoded once: [1600, 960, 480] for a listing.
export async function shrinkSet(file: File, sizes: number[]): Promise<Blob[]> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const out: Blob[] = [];
    for (const side of sizes) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d')!;
      if (side < 1600) g.imageSmoothingQuality = 'high';   // the small copies; the full photo stays as it always was
      g.drawImage(img, 0, 0, c.width, c.height);
      out.push(await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.84)));
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

export const ext = (f: File) => (f.type === 'video/quicktime' ? 'mov' : f.type.split('/')[1] || 'bin');

/** 'image' | 'video', or an error message in Hebrew when the file can't be used. */
export function checkMedia(f: File): { kind: 'image' | 'video' } | { error: string } {
  const kind = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : null;
  if (!kind) return { error: 'אפשר להעלות רק תמונות או סרטונים' };
  const limit = kind === 'image' ? MAX_IMAGE_MB : MAX_VIDEO_MB;
  if (f.size > limit * 1024 * 1024) return { error: `${kind === 'image' ? 'תמונה' : 'סרטון'} גדול מדי. עד ${limit}MB` };
  return { kind };
}
