// Photos and videos of a listing that is already published ("עריכת פריט" → תמונות): load them,
// then save a new set (removed ones deleted, new ones uploaded, the order stored in `sort`).
// RLS and the item-photos bucket let only the owner do any of it.
import { mediaUrl, supabase } from './items';
import { ext } from './media';
import { photoVariantPaths } from './photo-sizes';
import { uploadListingPhoto } from './upload-photo';
import { sampleMe } from './sample';

/** One tile: an existing file (id + path) or a new one picked in the browser (file). */
export type EditMedia = { key: string; id?: number; path?: string; file?: File; url: string; kind: 'image' | 'video' };

const sb = () => {
  const c = supabase();
  if (!c) throw new Error('השמירה לא זמינה כרגע. נסו שוב מאוחר יותר.');
  return c;
};

export async function loadItemMedia(itemId: number): Promise<EditMedia[]> {
  if (sampleMe()) return [];
  const { data, error } = await sb().from('item_photos').select('id, storage_path, media_type').eq('item_id', itemId).order('sort').order('id');
  if (error) throw new Error('לא הצלחנו לטעון את התמונות. נסו שוב.');
  return (data ?? []).map(r => ({ key: `db${r.id}`, id: r.id as number, path: r.storage_path as string, url: mediaUrl(r.storage_path as string), kind: r.media_type as 'image' | 'video' }));
}

/** `list` is the final set in the order shown. Photos come before videos, the first photo is the card's. */
export async function saveItemMedia(itemId: number, uid: string, before: EditMedia[], list: EditMedia[]) {
  const c = sb();
  const { data: { session } } = await c.auth.getSession();
  if (!session) throw new Error('פג תוקף ההתחברות. התחברו מחדש ונסו שוב.');
  if (!list.some(m => m.kind === 'image')) throw new Error('צריכה להישאר לפחות תמונה אחת.');
  const ordered = [...list.filter(m => m.kind === 'image'), ...list.filter(m => m.kind === 'video')];

  // new files first, so a failed upload leaves the old set untouched
  const added: { path: string; sort: number; kind: 'image' | 'video' }[] = [];
  for (const [i, m] of ordered.entries()) {
    if (!m.file) continue;
    let path: string;
    if (m.kind === 'image') {
      path = await uploadListingPhoto(c, `${uid}/${itemId}`, i, m.file).catch(() => '');
    } else {
      path = `${uid}/${itemId}/${i}-${crypto.randomUUID().slice(0, 8)}.${ext(m.file)}`;
      if ((await c.storage.from('item-photos').upload(path, m.file, { contentType: m.file.type, upsert: false })).error) path = '';
    }
    if (!path) throw new Error(`ההעלאה של ${m.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1} נכשלה. נסו קובץ אחר או חיבור יציב יותר.`);
    added.push({ path, sort: i, kind: m.kind });
  }
  if (added.length) {
    const { error } = await c.from('item_photos').insert(added.map(a => ({ item_id: itemId, storage_path: a.path, sort: a.sort, media_type: a.kind })));
    if (error) throw new Error('התמונות החדשות לא נשמרו, כנראה בגלל חיבור לא יציב. נסו שוב.');
  }
  const keptIds = new Set(list.filter(m => m.id).map(m => m.id!));
  const gone = before.filter(m => m.id && !keptIds.has(m.id));
  if (gone.length) {
    const { error } = await c.from('item_photos').delete().in('id', gone.map(m => m.id!));
    if (error) throw new Error('לא הצלחנו להסיר את התמונות שסומנו. נסו שוב.');
    await c.storage.from('item-photos').remove(gone.flatMap(m => [m.path!, ...photoVariantPaths(m.path!)]));
  }
  for (const [i, m] of ordered.entries()) {
    if (m.id) await c.from('item_photos').update({ sort: i }).eq('id', m.id);
  }
  fetch('/api/refresh', { method: 'POST', headers: { authorization: `Bearer ${session.access_token}` } }).catch(() => {});
}
