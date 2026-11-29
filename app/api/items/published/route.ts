// Called by the publish form once a listing is live: emails the staff and
// refreshes the cached pages so the item shows in "חדש להשכרה" right away.
import { revalidatePath } from 'next/cache';
import { admin, emailStaff, esc } from '@/lib/server';

const UNIT: Record<string, string> = { day: 'ליום', weekend: 'לסופ״ש', week: 'לשבוע', event: 'לאירוע' };

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const { itemId } = await req.json().catch(() => ({})) as { itemId?: number };
  const a = admin();
  if (!a) return Response.json({ error: 'not configured' }, { status: 503 });
  if (!token || !Number.isInteger(itemId)) return Response.json({ error: 'bad request' }, { status: 400 });

  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const { data: it } = await a.from('items')
    .select('id, title, description, price_agorot, price_unit, status, owner_id, approved_at, category_id, cities(name_he)')
    .eq('id', itemId).maybeSingle();
  if (!it || it.owner_id !== user.id || it.status !== 'active') return Response.json({ error: 'not found' }, { status: 404 });

  revalidatePath('/', 'layout');

  // one alert per listing: only in the first minutes after it went live
  const fresh = it.approved_at && Date.now() - new Date(it.approved_at).getTime() < 10 * 60e3;
  if (fresh) {
    const [{ data: p }, { data: pp }] = await Promise.all([
      a.from('profiles').select('first_name').eq('id', user.id).maybeSingle(),
      a.from('profile_private').select('username, last_name, email').eq('user_id', user.id).maybeSingle(),
    ]);
    const site = process.env.SITE_URL || new URL(req.url).origin;
    const city = (it.cities as unknown as { name_he: string } | null)?.name_he ?? '';
    const price = `₪${(it.price_agorot / 100).toLocaleString('he-IL')} ${UNIT[it.price_unit] ?? ''}`;
    await emailStaff(`פריט חדש פורסם: ${it.title}`, `
      <div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6">
        <h2 style="margin:0 0 8px">פריט חדש פורסם ב-4Rent</h2>
        <p style="margin:0"><b>${esc(it.title)}</b> · ${esc(price)} · ${esc(city)}</p>
        ${it.description ? `<p style="margin:8px 0;color:#555">${esc(it.description).slice(0, 400)}</p>` : ''}
        <p style="margin:8px 0">פורסם על ידי ${esc(p?.first_name ?? '')} ${esc(pp?.last_name ?? '')} (${esc(pp?.username ?? '')}, ${esc(pp?.email ?? '')})</p>
        <p><a href="${site}/item/${it.id}">לצפייה בפריט באתר</a></p>
      </div>`);
  }
  return Response.json({ ok: true });
}
