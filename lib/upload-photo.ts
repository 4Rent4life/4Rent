'use client';
// Uploads one listing photo to the item-photos bucket in its sizes (see photo-sizes.ts) and returns
// the path to store in item_photos. The small files go first: if one fails the photo is stored
// as a plain full-size file (no marker), so a size that does not exist is never asked for.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ext, shrinkSet } from './media';
import { PHOTO_MARK, PHOTO_SIZES } from './photo-sizes';

export async function uploadListingPhoto(c: SupabaseClient, folder: string, index: number, file: File): Promise<string> {
  const base = `${folder}/${index}-${crypto.randomUUID().slice(0, 8)}`;
  const bucket = c.storage.from('item-photos');
  const sizes = await shrinkSet(file, [1600, ...PHOTO_SIZES]).catch(() => null);
  if (!sizes) {   // the browser could not decode it: store the file as it is, like before
    const path = `${base}.${file.type === 'image/jpeg' ? 'jpg' : ext(file)}`;
    const { error } = await bucket.upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    return path;
  }
  const [full, ...small] = sizes;
  const smallOk = (await Promise.all(small.map((b, i) =>
    bucket.upload(`${base}.v${PHOTO_SIZES[i]}.jpg`, b, { contentType: 'image/jpeg', upsert: false }))))
    .every(r => !r.error);
  const path = base + (smallOk ? PHOTO_MARK : '.jpg');
  const { error } = await bucket.upload(path, full, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}
