// Called by the publish form once a listing is live: emails the staff and
// refreshes the cached pages so the item shows in "חדש להשכרה" right away.
import { revalidatePath } from 'next/cache';
import { facts, mailStaff, siteUrl } from '@/lib/mail';
import { admin, esc } from '@/lib/server';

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

    const body = `
      <p style="margin:0 0 12px">הועלה פריט חדש לאתר על ידי <b>${esc(who)}</b>. היכנסו לקישור כדי לבחון אותו.</p>
      ${cover ? `<img src="${cover}" alt="" width="468" style="display:block;width:100%;max-width:468px;height:auto;border-radius:12px;margin:0 0 6px">` : ''}
      ${facts([
        ['שם הפריט', it.title],
        ['קטגוריה', category],
        ['מחיר', price],
        ['יישוב', city],
        ['מדיה', `${photos.length} תמונות${videos ? `, ${videos} סרטונים` : ''}`],
      ])}
      ${it.description ? `<p style="margin:10px 0 4px;color:#6B5A4E;font-size:14px">תיאור</p><p style="margin:0;white-space:pre-line">${esc(it.description.slice(0, 600))}${it.description.length > 600 ? '…' : ''}</p>` : ''}
      <p style="margin:16px 0 4px;color:#6B5A4E;font-size:14px">פרטי המפרסם</p>
      ${facts([
        ['שם', who],
        ['שם משתמש', pp?.username ?? ''],
        ['מייל', pp?.email ?? ''],
        ...(phone ? [['טלפון', phone] as [string, string]] : []),
      ])}`;
    await mailStaff(
      `פריט חדש הועלה לאתר: ${it.title}`, body,
      `הועלה פריט חדש לאתר על ידי ${who}: ${it.title} (${category}, ${price}, ${city}). לבחינה: ${link}`,
      { title: 'פריט חדש הועלה לאתר', cta: { label: 'לבחינת הפריט באתר', href: link }, dedupe: `new-item:${it.id}` },
    );
  } else {
    console.warn('items/published: not fresh, no alert', it.id, it.approved_at);
  }
  return Response.json({ ok: true });
}
