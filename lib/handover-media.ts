// Photos and videos of the item at the handover ('pickup') and when it comes back ('return'),
// in the private "handover" bucket: only the two sides (and staff, through the admin area) can
// open them. Every file carries when and where it was taken (lib/live-photo.ts).
import { supabase } from './items';
import { sampleMe } from './sample';

export type MediaStage = 'pickup' | 'return';
export type HandoverMedia = {
  id: number; uploader_id: string; storage_path: string; media_type: 'image' | 'video'; created_at: string; url: string;
  taken_at: string | null; lat: number | null; lon: number | null;
};
export type Stamp = { taken_at: string; lat: number | null; lon: number | null; accuracy_m: number | null };

const sb = () => {
  const c = supabase();
  if (!c) throw new Error('התמונות לא זמינות כרגע. נסו שוב מאוחר יותר.');
  return c;
};

/** One stage's files, oldest first, each with a short-lived link. */
export async function loadHandoverMedia(id: number, stage: MediaStage): Promise<HandoverMedia[]> {
  if (sampleMe()) return [];
  const c = sb();
  const { data, error } = await c.from('booking_media').select('id, uploader_id, storage_path, media_type, created_at, taken_at, lat, lon')
    .eq('booking_id', id).eq('stage', stage).order('created_at');
  if (error) throw new Error('לא הצלחנו לטעון את התמונות. נסו לרענן.');
  const list = (data ?? []) as Omit<HandoverMedia, 'url'>[];
  if (!list.length) return [];
  const { data: signed } = await c.storage.from('handover').createSignedUrls(list.map(m => m.storage_path), 3600);
  const urlOf = (p: string) => signed?.find(x => x.path === p)?.signedUrl ?? '';
  return list.map(m => ({ ...m, url: urlOf(m.storage_path) }));
}

/** An upload error; `refused` = the site said no (not a lost signal), so it is not retried by itself. */
export type UploadError = Error & { refused: boolean };
const refused = (msg: string, yes: boolean): UploadError => Object.assign(new Error(msg), { refused: yes });

export async function addHandoverMedia(id: number, uid: string, stage: MediaStage, file: Blob, kind: 'image' | 'video', extension: string, stamp: Stamp) {
  const c = sb();
  const path = `${id}/${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extension}`;
  const up = await c.storage.from('handover').upload(path, file, { contentType: kind === 'image' ? 'image/jpeg' : (file as File).type || 'video/mp4', upsert: false });
  const status = (up.error as { status?: number; statusCode?: string } | null)?.status ?? Number((up.error as { statusCode?: string } | null)?.statusCode);
  if (up.error) throw refused('ההעלאה נכשלה. בדקו את החיבור ונסו שוב.', status >= 400 && status < 500);
  const { error } = await c.from('booking_media').insert({ booking_id: id, storage_path: path, media_type: kind, stage, ...stamp });
  if (error) {
    await c.storage.from('handover').remove([path]);
    // our own rules (limits, already sent) and permissions: the site refused it, retrying won't help
    const rule = error.code === '23514' || error.code === '42501';
    throw refused(rule ? error.message : 'הקובץ לא נשמר, כנראה בגלל חיבור לא יציב. בדקו את החיבור ונסו שוב, או צלמו מחדש.', rule);
  }
}

export async function removeHandoverMedia(m: Pick<HandoverMedia, 'id' | 'storage_path'>) {
  const c = sb();
  const { error } = await c.from('booking_media').delete().eq('id', m.id);
  if (error) throw new Error('הקובץ לא הוסר, כנראה בגלל חיבור לא יציב. בדקו את החיבור ונסו שוב.');
  await c.storage.from('handover').remove([m.storage_path]);
}
