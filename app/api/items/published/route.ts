// Called by the publish form once a listing is live: emails the staff and
// refreshes the cached pages so the item shows in "חדש להשכרה" right away.
import { revalidatePath } from 'next/cache';
import { itemLive, staffNewItem, type ItemData } from '@/lib/email-templates';
import { mailStaff, mailUser } from '@/lib/mail';
import { admin } from '@/lib/server';

const UNIT: Record<string, string> = { day: 'ליום', weekend: 'לסופ״ש', week: 'לשבוע', event: 'לאירוע' };

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const { itemId } = await req.json().catch(() => ({})) as { itemId?: number };
  const a = admin();
  if (!a) return Response.json({ error: 'not configured' }, { status: 503 });
  if (!token || !Number.isInteger(itemId)) return Response.json({ error: 'bad request' }, { status: 400 });

  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const { data: it, error: itErr } = await a.from('items')
    .select('id, title, description, price_agorot, price_unit, status, owner_id, approved_at, category_id, categories(name_he), cities(name_he)')
    .eq('id', itemId).maybeSingle();
  if (!it || it.owner_id !== user.id || it.status !== 'active') {
    console.error('items/published: item not found or not live', itemId, itErr?.message ?? '', it ? `${it.status} owner-match=${it.owner_id === user.id}` : 'no row');
    return Response.json({ error: 'not found' }, { status: 404 });
  }

  revalidatePath('/', 'layout');

  // one alert per listing: only in the first minutes after it went live
  const fresh = it.approved_at && Date.now() - new Date(it.approved_at).getTime() < 10 * 60e3;
  if (fresh) {
    const [{ data: p }, { data: pp }, { data: media }] = await Promise.all([
      a.from('profiles').select('first_name').eq('id', user.id).maybeSingle(),
      a.from('profile_private').select('username, last_name, email, phone').eq('user_id', user.id).maybeSingle(),
      a.from('item_photos').select('storage_path, media_type').eq('item_id', it.id).order('sort'),
    ]);
    const one = <T,>(x: unknown) => (Array.isArray(x) ? x[0] : x) as T | null;
    const city = one<{ name_he: string }>(it.cities)?.name_he ?? '';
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
    const staff = staffNewItem(data, link);
    await mailStaff(staff.subject, staff.html, staff.text, { title: staff.title, cta: staff.cta, dedupe: `new-item:${it.id}` });
    // and to the owner: "your item is live", with ways to share it
    const base = new URL(req.url).origin;
    await mailUser(user.id, 'listing_update', `live:${it.id}`, first => itemLive(data, first, link, base));  } else {
    console.warn('items/published: not fresh, no alert', it.id, it.approved_at);
  }
  return Response.json({ ok: true });
}
