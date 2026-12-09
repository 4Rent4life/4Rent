// Saves a new listing to the database, in this order: the item as a draft, its private pickup
// address, the photos/videos (uploaded to the item-photos bucket), then status active. If anything
// fails half way the draft stays hidden from everyone but its owner. Then the staff are told
// (/api/items/published) and the listing is returned in the site's Item shape.
import type { Account } from '@/lib/account';
import type { Item, PriceUnit } from '@/lib/data';
import { mediaUrl, supabase } from '@/lib/items';
import { uploadListingPhoto } from '@/lib/upload-photo';
import { ext } from '@/lib/media';
import { listPrice } from '@/lib/money';
import type { City } from './CityBox';
import type { Media } from './MediaPicker';

type NewItem = {
  name: string; desc: string; cat: string; unit: PriceUnit; city: City; address: string; media: Media[];
  price: number; week: number; deposit: number;   // shekels; 0 = none
};

/** onStep gets the progress text shown on the submit button. Throws Hebrew messages for the visitor. */
export async function publishItem(f: NewItem, u: Account, onStep: (text: string) => void): Promise<Item & { held: boolean }> {
  const c = supabase();
  if (!c) throw new Error('הפרסום לא זמין כרגע. נסו שוב מאוחר יותר.');
  const { data: { session } } = await c.auth.getSession();
  if (!session) throw new Error('פג תוקף ההתחברות. התחברו מחדש ונסו שוב.');

  onStep('שומרים את הפרטים…');
  const { data: cityRow } = await c.from('cities').select('id, region_id').eq('name_he', f.city.name).maybeSingle();
  if (!cityRow) throw new Error('לא מצאנו את היישוב. בחרו יישוב אחר מהרשימה.');
  // the public map shows an approximate spot (a few hundred metres off); the address stays private
  const { lat, lon } = f.city;
  const jitter = () => (Math.random() - 0.5) * 0.008;
  const { data: row, error } = await c.from('items').insert({
    category_id: f.cat, title: f.name.trim(), description: f.desc.trim(), price_agorot: Math.round(f.price * 100), price_unit: f.unit,
    week_price_agorot: f.week ? Math.round(f.week * 100) : null, deposit_agorot: f.deposit ? Math.round(f.deposit * 100) : null,
    city_id: cityRow.id, lat: lat + jitter(), lon: lon + jitter(), status: 'draft',
  }).select('id, lat, lon, created_at').single();
  if (error || !row) throw new Error(/לאמת/.test(error?.message ?? '') ? error!.message : 'הפריט לא נשמר, כנראה בגלל חיבור לא יציב. בדקו את החיבור ולחצו שוב על הפרסום.');
  const id = row.id as number;

  const { error: addrErr } = await c.from('item_private').insert({ item_id: id, pickup_address: f.address.trim() });
  if (addrErr) throw new Error('כתובת האיסוף לא נשמרה, כנראה בגלל חיבור לא יציב. בדקו את החיבור ולחצו שוב על הפרסום.');

  // main photo first, then the other photos, then videos
  const ordered = [...f.media.filter(m => m.kind === 'image'), ...f.media.filter(m => m.kind === 'video')];
  const rows: { item_id: number; storage_path: string; sort: number; media_type: 'image' | 'video' }[] = [];
  for (const [i, m] of ordered.entries()) {
    onStep(`מעלים ${m.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1} מתוך ${ordered.length}…`);
    const label = m.kind === 'image' ? 'תמונה' : 'סרטון';
    let path: string;
    if (m.kind === 'image') {
      path = await uploadListingPhoto(c, `${u.id}/${id}`, i, m.file).catch(() => '');
    } else {
      path = `${u.id}/${id}/${i}-${crypto.randomUUID().slice(0, 8)}.${ext(m.file)}`;
      if ((await c.storage.from('item-photos').upload(path, m.file, { contentType: m.file.type, upsert: false })).error) path = '';
    }
    if (!path) throw new Error(`ההעלאה של ${label} ${i + 1} נכשלה. נסו קובץ אחר או חיבור יציב יותר.`);
    rows.push({ item_id: id, storage_path: path, sort: i, media_type: m.kind });
  }
  const { error: phErr } = await c.from('item_photos').insert(rows);
  if (phErr) throw new Error('התמונות לא נשמרו, כנראה בגלל חיבור לא יציב. בדקו את החיבור ולחצו שוב על הפרסום.');

  onStep('מפרסמים…');
  const { data: live, error: liveErr } = await c.from('items').update({ status: 'active' }).eq('id', id).select('status').single();
  if (liveErr || !live) throw new Error(liveErr?.message.includes('מושעה') || liveErr?.message.includes('לאמת') ? liveErr.message : 'הפריט נשמר אבל עוד לא עלה לאתר, כנראה בגלל חיבור לא יציב. נסו שוב בעוד רגע, ואם זה חוזר כתבו לנו.');
  // the database holds a listing with a forbidden word for the staff (it is not live yet)
  const held = live.status !== 'active';

  // staff email + refresh the cached pages (the item is already live even if this fails)
  fetch('/api/items/published', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ itemId: id }),
  }).catch(() => {});

  return {
    held,
    id, title: f.name.trim(), categoryId: f.cat, price: listPrice(f.price), ownerPrice: f.price, unit: f.unit, city: f.city.name, regionId: cityRow.region_id as string,
    lat: row.lat, lon: row.lon, ownerFirstName: u.first, ownerVerified: false, ownerTrusted: false,
    ownerId: u.id, ownerAvatar: u.avatar,
    rating: null, reviews: 0, views: 0, featured: false, createdAt: row.created_at,
    description: f.desc.trim() || undefined,
    ownerWeekPrice: f.week || undefined, deposit: f.deposit || undefined,
    photos: rows.filter(r => r.media_type === 'image').map(r => mediaUrl(r.storage_path)),
    videos: rows.filter(r => r.media_type === 'video').map(r => mediaUrl(r.storage_path)),
  };
}
