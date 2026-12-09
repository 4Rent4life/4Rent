// Called by the publish form once a listing is saved: if it is live, emails the staff and
// refreshes the cached pages so the item shows in "חדש להשכרה" right away; if it was held for
// review (a forbidden word), emails the staff "מודעה ממתינה לאישור" instead.
import { revalidatePath } from 'next/cache';
import { categoryAlert, itemLive, staffHeldItem, staffNewItem, type ItemData } from '@/lib/email-templates';
import { mailStaff, mailUser } from '@/lib/mail';
import { admin } from '@/lib/server';

const UNIT: Record<string, string> = { day: 'ליום', week: 'לשבוע' };

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const { itemId } = await req.json().catch(() => ({})) as { itemId?: number };
  const a = admin();
  if (!a) return Response.json({ error: 'not configured' }, { status: 503 });
  if (!token || !Number.isInteger(itemId)) return Response.json({ error: 'bad request' }, { status: 400 });

  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const { data: it, error: itErr } = await a.from('items')
    .select('id, title, description, price_agorot, price_unit, status, owner_id, approved_at, created_at, category_id, categories(name_he), cities(name_he, region_id)')
    .eq('id', itemId).maybeSingle();
  if (!it || it.owner_id !== user.id || !['active', 'pending_review'].includes(it.status)) {
    console.error('items/published: item not found or not live', itemId, itErr?.message ?? '', it ? `${it.status} owner-match=${it.owner_id === user.id}` : 'no row');
    return Response.json({ error: 'not found' }, { status: 404 });
  }

  const held = it.status === 'pending_review';
  if (!held) revalidatePath('/', 'layout');

  // one alert per listing: only in the first minutes after it went live
  const since = held ? it.created_at : it.approved_at;
  const fresh = since && Date.now() - new Date(since).getTime() < 10 * 60e3;
  if (fresh) {
    const [{ data: p }, { data: pp }, { data: media }] = await Promise.all([
      a.from('profiles').select('first_name').eq('id', user.id).maybeSingle(),
      a.from('profile_private').select('username, last_name, email, phone').eq('user_id', user.id).maybeSingle(),
      a.from('item_photos').select('storage_path, media_type').eq('item_id', it.id).order('sort'),
    ]);
    const one = <T,>(x: unknown) => (Array.isArray(x) ? x[0] : x) as T | null;
    const city = one<{ name_he: string; region_id: string }>(it.cities)?.name_he ?? '';
    const category = one<{ name_he: string }>(it.categories)?.name_he ?? it.category_id;
    const price = `₪${(it.price_agorot / 100).toLocaleString('he-IL')} ${UNIT[it.price_unit] ?? ''}`;
    const who = [p?.first_name, pp?.last_name].filter(Boolean).join(' ') || pp?.username || 'משתמש';
    const link = `${new URL(req.url).origin}/item/${it.id}`;   // the site it was published on
    const photos = (media ?? []).filter(m => m.media_type === 'image');
    const videos = (media ?? []).length - photos.length;
    const cover = photos[0]
      ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/item-photos/${photos[0].storage_path.split('/').map(encodeURIComponent).join('/')}`
      : null;
    const phone = pp?.phone ? String(pp.phone).replace(/^972/, '0').replace(/^(\d{3})(\d+)$/, '$1-$2') : '';

    const data: ItemData = {
      id: it.id, title: it.title, category, price, city, description: it.description ?? null, cover,
      photos: photos.length, videos, publisher: { name: who, username: pp?.username ?? '', email: pp?.email ?? '', phone },
    };
    if (held) {
      const h = staffHeldItem(data, link);
      await mailStaff(h.subject, h.html, h.text, { title: h.title, cta: h.cta, dedupe: `held-item:${it.id}` });
      return Response.json({ ok: true });
    }
    const staff = staffNewItem(data, link);
    await mailStaff(staff.subject, staff.html, staff.text, { title: staff.title, cta: staff.cta, dedupe: `new-item:${it.id}` });
    // and to the owner: "your item is live", with ways to share it
    const base = new URL(req.url).origin;
    await mailUser(user.id, 'listing_update', `live:${it.id}`, first => itemLive(data, first, link, base));

    // and to everyone who saved this category, or a word it contains (in this region, or the whole country)
    const regionId = one<{ region_id: string }>(it.cities)?.region_id ?? null;
    const { data: subs } = await a.from('search_alerts').select('user_id, region_id, q, category_id').neq('user_id', user.id);
    const hay = `${it.title} ${it.description ?? ''} ${category}`.toLowerCase();
    const hit = new Map<string, string>();   // user → the word that matched ('' = the category)
    for (const x of subs ?? []) {
      if (x.region_id && x.region_id !== regionId) continue;
      const q = String(x.q ?? '').trim();
      if (q ? q.toLowerCase().split(/\s+/).every(w => hay.includes(w)) : x.category_id === it.category_id) hit.set(x.user_id as string, hit.get(x.user_id as string) ?? q);
    }
    await Promise.all([...hit].map(([uid, word]) => mailUser(uid, 'listing_update', `alert:${it.id}:${uid}`, first => categoryAlert(data, first, link, base, word))));
  } else {
    console.warn('items/published: not fresh, no alert', it.id, it.approved_at);
  }
  return Response.json({ ok: true });
}
