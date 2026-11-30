// Server side of the admin area. Every call: a valid session of a user with
// profiles.is_admin, then the service role does the work. Every change, and every
// look at private data (contact details, chats, pickup photos), goes to admin_log.
import 'server-only';
import { revalidatePath } from 'next/cache';
import type {
  BookingAdminRow, BookingDetail, ChatView, ItemAction, ItemRow, LogRow, Note, Overview, Range, SearchHit, UserAction, UserDetail, UserRow,
} from './admin-types';
import { mailTransition } from './booking-server';
import { layout, mailStaff, sendTo } from './mail';
import { admin, esc } from './server';

type A = NonNullable<ReturnType<typeof admin>>;
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = (bucket: string, path: string | null | undefined) =>
  path ? `${URL_}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}` : null;
const isTestEmail = (e: string | null | undefined) => !!e && /\.test$/i.test(e);
const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const lastDay = (during: string) => {
  const hi = during.slice(1, -1).split(',')[1];
  return new Date(Date.parse(`${hi}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
};
const firstDay = (during: string) => during.slice(1, -1).split(',')[0];

export class AdminError extends Error { constructor(msg: string, public status = 400) { super(msg); } }

/** The signed-in admin behind this request, or an error response. */
export async function requireAdmin(req: Request): Promise<{ a: A; uid: string; name: string }> {
  const a = admin();
  if (!a) throw new AdminError('השרת לא מוגדר (SUPABASE_SERVICE_ROLE_KEY)', 503);
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new AdminError('צריך להתחבר', 401);
  const { data: { user } } = await a.auth.getUser(token);
  if (!user) throw new AdminError('צריך להתחבר', 401);
  const { data: p } = await a.from('profiles').select('is_admin, first_name').eq('id', user.id).maybeSingle();
  if (!p?.is_admin) throw new AdminError('אין הרשאת מנהל', 403);
  return { a, uid: user.id, name: p.first_name ?? '' };
}

async function log(a: A, adminId: string, action: string, targetType: string, targetId: string | number | null, reason = '', details: object = {}) {
  await a.from('admin_log').insert({ admin_id: adminId, action, target_type: targetType, target_id: targetId === null ? null : String(targetId), reason: reason.slice(0, 500), details });
}

// ---------------------------------------------------------------------------
// people lookups shared by the lists
// ---------------------------------------------------------------------------
type Person = { first: string; last: string; username: string; email: string; phone: string; test: boolean };
async function people(a: A, ids: string[]): Promise<Map<string, Person>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  const map = new Map<string, Person>();
  if (!uniq.length) return map;
  const [{ data: p }, { data: pp }] = await Promise.all([
    a.from('profiles').select('id, first_name').in('id', uniq),
    a.from('profile_private').select('user_id, last_name, username, email, phone').in('user_id', uniq),
  ]);
  for (const id of uniq) {
    const x = pp?.find(r => r.user_id === id);
    map.set(id, { first: p?.find(r => r.id === id)?.first_name ?? '', last: x?.last_name ?? '', username: x?.username ?? '', email: x?.email ?? '', phone: x?.phone ?? '', test: isTestEmail(x?.email) });
  }
  return map;
}
async function testUserIds(a: A): Promise<Set<string>> {
  const { data } = await a.from('profile_private').select('user_id').like('email', '%.test');
  return new Set((data ?? []).map(r => r.user_id as string));
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
export async function overview(a: A, range: Range): Promise<Overview> {
  const now = Date.now();
  const span = range || 3650;
  const from = new Date(now - span * 864e5), prevFrom = new Date(now - 2 * span * 864e5);
  const test = await testUserIds(a);
  const notTest = <T extends Record<string, unknown>>(rows: T[] | null, ...keys: (keyof T)[]) => (rows ?? []).filter(r => keys.every(k => !test.has(r[k] as string)));

  const [{ data: users }, { data: items }, { data: bookings }, { data: pays }, { data: fails }, { data: reports }, { data: susp }, { data: mails24 }] = await Promise.all([
    a.from('profiles').select('id, created_at').gte('created_at', prevFrom.toISOString()),
    a.from('items').select('id, owner_id, title, status, created_at'),
    a.from('bookings').select('id, status, during, created_at, item_id, owner_id, renter_id, deposit_agorot, pay_owner_agorot, expires_at, cancelled_at, responded_at, items(title)').gte('created_at', prevFrom.toISOString()),
    a.from('payments').select('booking_id, kind, status, amount_agorot, provider, created_at').eq('status', 'succeeded').gte('created_at', prevFrom.toISOString()),
    a.from('notification_log').select('id').eq('status', 'failed').gte('created_at', new Date(now - 7 * 864e5).toISOString()),
    a.from('reports').select('id').eq('status', 'open'),
    a.from('profiles').select('id').not('suspended_until', 'is', null).gt('suspended_until', new Date().toISOString()),
    a.from('notification_log').select('status, created_at').gte('created_at', new Date(now - 864e5).toISOString()),
  ]);
  const { count: totalUsers } = await a.from('profiles').select('id', { count: 'exact', head: true });

  const inP = (iso: string) => Date.parse(iso) >= from.getTime();
  const inPrev = (iso: string) => Date.parse(iso) >= prevFrom.getTime() && Date.parse(iso) < from.getTime();
  const realUsers = (users ?? []).filter(u => !test.has(u.id));
  const realItems = notTest(items, 'owner_id');
  const realBookings = notTest(bookings, 'owner_id', 'renter_id');
  const sum = (rows: { kind: string; amount_agorot: number }[]) => rows.reduce((s, p) => s + (p.kind === 'refund' ? -1 : 1) * p.amount_agorot, 0);
  const realPays = (pays ?? []).filter(p => p.provider !== 'test');
  const testPays = (pays ?? []).filter(p => p.provider === 'test');

  const period = realBookings.filter(b => inP(b.created_at));
  const funnel = {
    requested: period.length,
    approved: period.filter(b => !!b.responded_at && b.status !== 'declined').length,
    paid: period.filter(b => ['paid', 'picked_up', 'completed'].includes(b.status)).length,
    pickedUp: period.filter(b => ['picked_up', 'completed'].includes(b.status)).length,
  };

  const days = Math.min(range || 30, 90);
  const series = Array.from({ length: days }, (_, i) => {
    const d = day(new Date(now - (days - 1 - i) * 864e5));
    return {
      day: d,
      bookings: realBookings.filter(b => day(new Date(b.created_at)) === d).length,
      users: realUsers.filter(u => day(new Date(u.created_at)) === d).length,
      items: realItems.filter(it => day(new Date(it.created_at)) === d).length,
    };
  });

  // recent activity: new accounts, listings and requests, newest first
  const names = await people(a, [...realBookings.slice(-40).flatMap(b => [b.owner_id, b.renter_id]), ...realItems.slice(-20).map(i => i.owner_id), ...realUsers.slice(-20).map(u => u.id)]);
  const nm = (id: string) => names.get(id)?.first || '—';
  const title = (b: { items: unknown }) => (b.items as { title?: string } | null)?.title ?? '';
  const recent: Overview['recent'] = [
    ...realUsers.map(u => ({ at: u.created_at, kind: 'user' as const, title: `${nm(u.id)} נרשם לאתר`, sub: 'משתמש חדש', href: `/admin/users/${u.id}` })),
    ...realItems.map(it => ({ at: it.created_at, kind: 'item' as const, title: it.title, sub: `מודעה חדשה של ${nm(it.owner_id)}`, href: `/admin/items?q=${it.id}` })),
    ...realBookings.map(b => ({ at: b.created_at, kind: 'booking' as const, title: title(b), sub: `${nm(b.renter_id)} ביקש לשכור מ${nm(b.owner_id)}`, href: `/admin/bookings/${b.id}`, amount: b.deposit_agorot + b.pay_owner_agorot })),
  ].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 12);

  const today = day(new Date());
  const { data: ahead } = await a.from('bookings').select('id, status, during, owner_id, renter_id, deposit_agorot, pay_owner_agorot, items(title)')
    .in('status', ['approved', 'paid']).order('during', { ascending: true }).limit(40);
  const aheadReal = notTest(ahead, 'owner_id', 'renter_id').filter(b => firstDay(b.during) >= today).slice(0, 10);
  const n2 = await people(a, aheadReal.flatMap(b => [b.owner_id, b.renter_id]));
  const upcoming = aheadReal.map(b => ({ id: b.id, first_day: firstDay(b.during), item: title(b), renter: n2.get(b.renter_id)?.first ?? '', owner: n2.get(b.owner_id)?.first ?? '', status: b.status, amount: b.deposit_agorot + b.pay_owner_agorot }));

  const { data: lastJob } = await a.from('notification_log').select('created_at').order('created_at', { ascending: false }).limit(1).maybeSingle();
  return {
    range,
    kpi: {
      fees: { value: sum(realPays.filter(p => inP(p.created_at))), prev: sum(realPays.filter(p => inPrev(p.created_at))), test: sum(testPays.filter(p => inP(p.created_at))) },
      bookings: { value: period.length, prev: realBookings.filter(b => inPrev(b.created_at)).length },
      users: { value: realUsers.filter(u => inP(u.created_at)).length, prev: realUsers.filter(u => inPrev(u.created_at)).length, total: (totalUsers ?? 0) - test.size },
      items: { value: realItems.filter(i => inP(i.created_at)).length, prev: realItems.filter(i => inPrev(i.created_at)).length, active: realItems.filter(i => i.status === 'active').length },
    },
    funnel, series, recent, upcoming,
    attention: {
      expiring: realBookings.filter(b => b.status === 'requested' && b.expires_at && Date.parse(b.expires_at) - now < 6 * 36e5).length,
      failedMails: fails?.length ?? 0, openReports: reports?.length ?? 0,
      ownerCancels: realBookings.filter(b => b.status === 'cancelled_by_owner' && b.cancelled_at && now - Date.parse(b.cancelled_at) < 7 * 864e5).length,
      suspended: susp?.length ?? 0,
    },
    health: { lastJobAt: lastJob?.created_at ?? null, mailsSent24h: (mails24 ?? []).filter(m => m.status === 'sent').length, mailsFailed24h: (mails24 ?? []).filter(m => m.status === 'failed').length },
  };
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
async function userRows(a: A, ids: string[]): Promise<UserRow[]> {
  if (!ids.length) return [];
  const [{ data: p }, { data: pp }, { data: its }, { data: bks }] = await Promise.all([
    a.from('profiles').select('id, first_name, avatar_path, created_at, is_admin, id_verified_at, is_trusted, reliability_strikes, suspended_until, cities(name_he)').in('id', ids),
    a.from('profile_private').select('user_id, last_name, username, email, phone').in('user_id', ids),
    a.from('items').select('owner_id').in('owner_id', ids).neq('status', 'removed'),
    a.from('bookings').select('owner_id, renter_id').or(`owner_id.in.(${ids.join(',')}),renter_id.in.(${ids.join(',')})`),
  ]);
  const auth = await Promise.all(ids.map(id => a.auth.admin.getUserById(id).then(r => r.data.user, () => null)));
  return ids.map((id, i) => {
    const r = p?.find(x => x.id === id), x = pp?.find(y => y.user_id === id);
    return {
      id, first: r?.first_name ?? '', last: x?.last_name ?? '', username: x?.username ?? '', email: x?.email ?? '', phone: x?.phone ?? '',
      city: (r?.cities as unknown as { name_he: string } | null)?.name_he ?? null, avatar: pub('avatars', r?.avatar_path),
      created_at: r?.created_at ?? '', last_sign_in_at: auth[i]?.last_sign_in_at ?? null,
      is_admin: !!r?.is_admin, verified: !!r?.id_verified_at, trusted: !!r?.is_trusted, strikes: r?.reliability_strikes ?? 0,
      suspended: !!r?.suspended_until && Date.parse(r.suspended_until) > Date.now(), test: isTestEmail(x?.email),
      items: (its ?? []).filter(t => t.owner_id === id).length,
      bookings: (bks ?? []).filter(b => b.owner_id === id || b.renter_id === id).length,
    };
  });
}

export async function users(a: A, q: string, filter: string, page: number) {
  const size = 25;
  let ids: string[];
  const term = q.trim();
  if (term) {
    const like = `%${term.replace(/[%,()]/g, '')}%`;
    const digits = term.replace(/\D/g, '').replace(/^0/, '972');
    const [{ data: byName }, { data: byPriv }] = await Promise.all([
      a.from('profiles').select('id').ilike('first_name', like).limit(100),
      a.from('profile_private').select('user_id').or(`username.ilike.${like},email.ilike.${like},last_name.ilike.${like}${digits.length >= 4 ? `,phone.ilike.%${digits}%` : ''}`).limit(100),
    ]);
    ids = [...new Set([...(byName ?? []).map(r => r.id), ...(byPriv ?? []).map(r => r.user_id)])];
  } else {
    let qy = a.from('profiles').select('id').order('created_at', { ascending: false }).limit(1000);
    if (filter === 'admins') qy = qy.eq('is_admin', true);
    if (filter === 'suspended') qy = qy.gt('suspended_until', new Date().toISOString());
    if (filter === 'new') qy = qy.gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString());
    ids = ((await qy).data ?? []).map(r => r.id);
  }
  const test = await testUserIds(a);
  if (filter !== 'test') ids = ids.filter(id => !test.has(id)); else ids = ids.filter(id => test.has(id));
  const total = ids.length;
  const rows = await userRows(a, ids.slice(page * size, page * size + size));
  return { rows: rows.sort((x, y) => y.created_at.localeCompare(x.created_at)), total, size };
}

export async function userDetail(a: A, adminId: string, id: string): Promise<UserDetail> {
  const [row] = await userRows(a, [id]);
  if (!row?.created_at) throw new AdminError('המשתמש לא נמצא', 404);
  const [{ data: pp }, authRes, { data: its }, { data: bks }] = await Promise.all([
    a.from('profile_private').select('marketing_opt_in_at, terms_accepted_at, email_verified_at').eq('user_id', id).maybeSingle(),
    a.auth.admin.getUserById(id),
    a.from('items').select('id').eq('owner_id', id).order('created_at', { ascending: false }),
    a.from('bookings').select('id').or(`owner_id.eq.${id},renter_id.eq.${id}`).order('created_at', { ascending: false }).limit(50),
  ]);
  await log(a, adminId, 'user.view_private', 'user', id);
  return {
    user: { ...row, marketing: !!pp?.marketing_opt_in_at, terms_at: pp?.terms_accepted_at ?? null, email_verified: !!pp?.email_verified_at,
      banned_until: (authRes.data.user as { banned_until?: string } | null)?.banned_until ?? null },
    items: await itemRows(a, (its ?? []).map(r => r.id)),
    bookings: await bookingRows(a, (bks ?? []).map(r => r.id)),
    notes: await notes(a, 'user', id), log: await logFor(a, 'user', id),
  };
}

export async function userAction(a: A, adminId: string, id: string, action: UserAction, reason: string) {
  if (!reason.trim()) throw new AdminError('צריך לכתוב סיבה');
  if (id === adminId && (action === 'removeAdmin' || action === 'suspend')) throw new AdminError('אי אפשר לבצע את הפעולה הזו על החשבון שלך');
  const upd = (v: Record<string, unknown>) => a.from('profiles').update(v).eq('id', id);
  let details: object = {};
  switch (action) {
    case 'suspend': {
      await upd({ suspended_until: 'infinity' });
      await a.auth.admin.updateUserById(id, { ban_duration: '876000h' });       // ends sessions, blocks sign-in
      const { data: live } = await a.from('items').select('id').eq('owner_id', id).eq('status', 'active');
      const paused = (live ?? []).map(r => r.id);
      if (paused.length) await a.from('items').update({ status: 'paused' }).in('id', paused);
      details = { paused_items: paused };
      break;
    }
    case 'unsuspend': {
      await upd({ suspended_until: null });
      await a.auth.admin.updateUserById(id, { ban_duration: 'none' });
      // bring back the listings this suspension paused
      const { data: last } = await a.from('admin_log').select('details').eq('action', 'user.suspend').eq('target_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle();
      const back = ((last?.details as { paused_items?: number[] } | null)?.paused_items ?? []);
      if (back.length) await a.from('items').update({ status: 'active' }).in('id', back).eq('status', 'paused');
      details = { restored_items: back };
      break;
    }
    case 'resetStrikes': await upd({ reliability_strikes: 0 }); break;
    case 'verify': await upd({ id_verified_at: new Date().toISOString() }); break;
    case 'unverify': await upd({ id_verified_at: null }); break;
    case 'trust': await upd({ is_trusted: true }); break;
    case 'untrust': await upd({ is_trusted: false }); break;
    case 'makeAdmin': await upd({ is_admin: true }); break;
    case 'removeAdmin': await upd({ is_admin: false }); break;
    default: throw new AdminError('פעולה לא מוכרת');
  }
  await log(a, adminId, `user.${action}`, 'user', id, reason, details);
  revalidatePath('/', 'layout');
}

export async function messageUser(a: A, adminId: string, id: string, subject: string, body: string) {
  if (!subject.trim() || !body.trim()) throw new AdminError('צריך נושא ותוכן');
  const { data: pp } = await a.from('profile_private').select('email').eq('user_id', id).maybeSingle();
  if (!pp?.email || isTestEmail(pp.email)) throw new AdminError('למשתמש אין כתובת מייל אמיתית');
  const html = layout(subject, `<p>${esc(body).replace(/\n/g, '<br>')}</p>`, undefined, 'המייל נשלח מצוות 4Rent. אפשר להשיב אליו.');
  const r = await sendTo(pp.email, { subject, html, text: body });
  if (!r.ok) throw new AdminError('המייל לא נשלח: ' + (r.error ?? ''));
  await log(a, adminId, 'user.message', 'user', id, subject, { body: body.slice(0, 2000) });
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------
async function itemRows(a: A, ids: number[]): Promise<ItemRow[]> {
  if (!ids.length) return [];
  const { data } = await a.from('items')
    .select('id, title, status, price_agorot, price_unit, views, is_featured, created_at, owner_id, categories(name_he), cities(name_he), item_photos(storage_path, media_type, sort)')
    .in('id', ids);
  const { data: bk } = await a.from('bookings').select('item_id').in('item_id', ids);
  const who = await people(a, (data ?? []).map(r => r.owner_id));
  const rows = (data ?? []).map(r => {
    const photos = ((r.item_photos ?? []) as { storage_path: string; media_type: string; sort: number }[]).filter(p => p.media_type === 'image').sort((x, y) => x.sort - y.sort);
    return {
      id: r.id, title: r.title, status: r.status, category: (r.categories as unknown as { name_he: string })?.name_he ?? '',
      city: (r.cities as unknown as { name_he: string })?.name_he ?? '', price: r.price_agorot, unit: r.price_unit, views: r.views,
      featured: r.is_featured, created_at: r.created_at, owner_id: r.owner_id, owner: `${who.get(r.owner_id)?.first ?? ''} ${who.get(r.owner_id)?.last ?? ''}`.trim(),
      cover: pub('item-photos', photos[0]?.storage_path), bookings: (bk ?? []).filter(b => b.item_id === r.id).length, test: !!who.get(r.owner_id)?.test,
    };
  });
  return ids.map(id => rows.find(r => r.id === id)).filter((r): r is ItemRow => !!r);
}

export async function items(a: A, q: string, status: string, page: number) {
  const size = 25;
  let qy = a.from('items').select('id, owner_id').order('created_at', { ascending: false }).limit(2000);
  if (status && status !== 'all') qy = qy.eq('status', status);
  const term = q.trim();
  if (/^\d+$/.test(term)) qy = qy.eq('id', Number(term));
  else if (term) qy = qy.ilike('title', `%${term.replace(/[%,()]/g, '')}%`);
  const { data } = await qy;
  const test = await testUserIds(a);
  const ids = (data ?? []).filter(r => !test.has(r.owner_id)).map(r => r.id);
  return { rows: await itemRows(a, ids.slice(page * size, page * size + size)), total: ids.length, size };
}

export async function itemAction(a: A, adminId: string, id: number, action: ItemAction, reason: string) {
  if (!reason.trim()) throw new AdminError('צריך לכתוב סיבה');
  const v: Record<ItemAction, Record<string, unknown>> = {
    pause: { status: 'paused' }, activate: { status: 'active' }, remove: { status: 'removed' }, feature: { is_featured: true }, unfeature: { is_featured: false },
  };
  if (!v[action]) throw new AdminError('פעולה לא מוכרת');
  const { error } = await a.from('items').update(v[action]).eq('id', id);
  if (error) throw new AdminError(error.message);
  await log(a, adminId, `item.${action}`, 'item', id, reason);
  revalidatePath('/', 'layout');
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------
async function bookingRows(a: A, ids: number[]): Promise<BookingAdminRow[]> {
  if (!ids.length) return [];
  const { data } = await a.from('bookings').select('id, status, during, created_at, item_id, owner_id, renter_id, price_agorot, deposit_agorot, pay_owner_agorot, paid_at, items(title)').in('id', ids);
  const who = await people(a, (data ?? []).flatMap(b => [b.owner_id, b.renter_id]));
  const rows = (data ?? []).map(b => ({
    id: b.id, status: b.status, first_day: firstDay(b.during), last_day: lastDay(b.during), created_at: b.created_at,
    item_id: b.item_id, item: (b.items as unknown as { title: string })?.title ?? '',
    owner_id: b.owner_id, owner: who.get(b.owner_id)?.first ?? '', renter_id: b.renter_id, renter: who.get(b.renter_id)?.first ?? '',
    price: b.price_agorot, deposit: b.deposit_agorot, pay_owner: b.pay_owner_agorot, paid_at: b.paid_at,
    test: !!who.get(b.owner_id)?.test || !!who.get(b.renter_id)?.test,
  }));
  return ids.map(id => rows.find(r => r.id === id)).filter((r): r is BookingAdminRow => !!r);
}

export async function bookings(a: A, q: string, status: string, page: number) {
  const size = 25;
  let qy = a.from('bookings').select('id, owner_id, renter_id').order('created_at', { ascending: false }).limit(2000);
  if (status === 'open') qy = qy.in('status', ['requested', 'approved', 'paid', 'picked_up']);
  else if (status && status !== 'all') qy = qy.eq('status', status);
  const term = q.trim().replace(/^#/, '');
  if (/^\d+$/.test(term)) qy = qy.eq('id', Number(term));
  const { data } = await qy;
  const test = await testUserIds(a);
  const ids = (data ?? []).filter(r => !test.has(r.owner_id) && !test.has(r.renter_id)).map(r => r.id);
  return { rows: await bookingRows(a, ids.slice(page * size, page * size + size)), total: ids.length, size };
}

export async function bookingDetail(a: A, id: number): Promise<BookingDetail> {
  const { data: b } = await a.from('bookings').select('*').eq('id', id).maybeSingle();
  if (!b) throw new AdminError('ההזמנה לא נמצאה', 404);
  const [row] = await bookingRows(a, [id]);
  const who = await people(a, [b.owner_id, b.renter_id]);
  const [{ data: ip }, { data: pays }] = await Promise.all([
    a.from('item_private').select('pickup_address').eq('item_id', b.item_id).maybeSingle(),
    a.from('payments').select('id, kind, status, amount_agorot, provider, created_at').eq('booking_id', id).order('created_at'),
  ]);
  return {
    booking: {
      ...row, request_message: b.request_message, owner_fee: b.owner_fee_agorot, renter_fee: b.renter_fee_agorot, vat: b.vat_included_agorot, units: b.units,
      responded_at: b.responded_at, picked_up_at: b.picked_up_at, completed_at: b.completed_at, cancelled_at: b.cancelled_at,
      pickup_ok_owner_at: b.pickup_ok_owner_at, pickup_ok_renter_at: b.pickup_ok_renter_at,
      owner_payment_sent_at: b.owner_payment_sent_at, owner_payment_received_at: b.owner_payment_received_at,
      owner_phone: who.get(b.owner_id)?.phone ?? '', renter_phone: who.get(b.renter_id)?.phone ?? '',
      owner_email: who.get(b.owner_id)?.email ?? '', renter_email: who.get(b.renter_id)?.email ?? '', pickup_address: ip?.pickup_address ?? '',
    },
    payments: (pays ?? []).map(p => ({ id: p.id, kind: p.kind, status: p.status, amount: p.amount_agorot, provider: p.provider, created_at: p.created_at })),
    notes: await notes(a, 'booking', String(id)), log: await logFor(a, 'booking', String(id)),
  };
}

/** The chat and pickup photos of one booking. Needs a reason; always logged. */
export async function bookingChat(a: A, adminId: string, id: number, reason: string): Promise<ChatView> {
  if (!reason.trim()) throw new AdminError('צריך לכתוב למה צופים בצ\'אט');
  const { data: b } = await a.from('bookings').select('owner_id, renter_id').eq('id', id).maybeSingle();
  if (!b) throw new AdminError('ההזמנה לא נמצאה', 404);
  const who = await people(a, [b.owner_id, b.renter_id]);
  const nm = (uid: string) => `${who.get(uid)?.first ?? ''}${uid === b.owner_id ? ' (בעל הפריט)' : ' (שוכר)'}`;
  const [{ data: msgs }, { data: media }] = await Promise.all([
    a.from('booking_messages').select('id, sender_id, body, created_at').eq('booking_id', id).order('created_at'),
    a.from('booking_media').select('id, uploader_id, storage_path, media_type, created_at').eq('booking_id', id).order('created_at'),
  ]);
  const signed = media?.length ? (await a.storage.from('handover').createSignedUrls(media.map(m => m.storage_path), 1800)).data ?? [] : [];
  await log(a, adminId, 'booking.view_chat', 'booking', id, reason);
  return {
    messages: (msgs ?? []).map(m => ({ id: m.id, sender: nm(m.sender_id), body: m.body, created_at: m.created_at })),
    media: (media ?? []).map(m => ({ id: m.id, uploader: nm(m.uploader_id), url: signed.find(s => s.path === m.storage_path)?.signedUrl ?? '', type: m.media_type as 'image' | 'video', created_at: m.created_at })),
  };
}

export async function bookingCancel(a: A, adminId: string, id: number, side: 'owner' | 'renter', reason: string, base: string) {
  if (!reason.trim()) throw new AdminError('צריך לכתוב סיבה');
  const to = side === 'owner' ? 'cancelled_by_owner' : 'cancelled_by_renter';
  const { error } = await a.rpc('booking_transition', { p_booking_id: id, p_to: to });   // as the system
  if (error) throw new AdminError(error.message);
  await log(a, adminId, 'booking.cancel', 'booking', id, reason, { as: to });
  try { await mailTransition(id, to, base); } catch (e) { console.error('admin cancel mail', e); }
}

// ---------------------------------------------------------------------------
// Notes, log, search, export
// ---------------------------------------------------------------------------
async function authorNames(a: A, ids: (string | null)[]) {
  const map = new Map<string, string>();
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  if (list.length) for (const r of (await a.from('profiles').select('id, first_name').in('id', list)).data ?? []) map.set(r.id, r.first_name ?? '');
  return map;
}
export async function notes(a: A, type: string, id: string): Promise<Note[]> {
  const { data } = await a.from('admin_notes').select('id, body, created_at, author_id').eq('target_type', type).eq('target_id', id).order('created_at', { ascending: false });
  const n = await authorNames(a, (data ?? []).map(r => r.author_id));
  return (data ?? []).map(r => ({ id: r.id, body: r.body, created_at: r.created_at, author: n.get(r.author_id ?? '') ?? '' }));
}
export async function addNote(a: A, adminId: string, type: string, id: string, body: string) {
  if (!['user', 'item', 'booking'].includes(type) || !body.trim()) throw new AdminError('הערה ריקה');
  await a.from('admin_notes').insert({ target_type: type, target_id: id, author_id: adminId, body: body.trim().slice(0, 2000) });
}
async function logFor(a: A, type: string, id: string): Promise<LogRow[]> {
  const { data } = await a.from('admin_log').select('id, created_at, admin_id, action, target_type, target_id, reason').eq('target_type', type).eq('target_id', id).order('created_at', { ascending: false }).limit(50);
  const n = await authorNames(a, (data ?? []).map(r => r.admin_id));
  return (data ?? []).map(r => ({ id: r.id, at: r.created_at, admin: n.get(r.admin_id ?? '') ?? '', action: r.action, target_type: r.target_type, target_id: r.target_id, reason: r.reason }));
}
export async function adminLog(a: A, page: number) {
  const size = 50;
  const { data, count } = await a.from('admin_log').select('id, created_at, admin_id, action, target_type, target_id, reason', { count: 'exact' })
    .order('created_at', { ascending: false }).range(page * size, page * size + size - 1);
  const n = await authorNames(a, (data ?? []).map(r => r.admin_id));
  return { rows: (data ?? []).map(r => ({ id: r.id, at: r.created_at, admin: n.get(r.admin_id ?? '') ?? '', action: r.action, target_type: r.target_type, target_id: r.target_id, reason: r.reason })), total: count ?? 0, size };
}

export async function search(a: A, q: string): Promise<SearchHit[]> {
  const term = q.trim();
  if (term.length < 2) return [];
  const hits: SearchHit[] = [];
  const num = term.replace(/^#/, '');
  if (/^\d+$/.test(num)) {
    const [{ data: b }, { data: it }] = await Promise.all([
      a.from('bookings').select('id, items(title)').eq('id', Number(num)).maybeSingle(),
      a.from('items').select('id, title').eq('id', Number(num)).maybeSingle(),
    ]);
    if (b) hits.push({ kind: 'booking', id: String(b.id), title: `הזמנה #${b.id}`, sub: (b.items as unknown as { title: string })?.title ?? '', href: `/admin/bookings/${b.id}` });
    if (it) hits.push({ kind: 'item', id: String(it.id), title: it.title, sub: `מודעה #${it.id}`, href: `/admin/items?q=${it.id}` });
  }
  const u = await users(a, term, 'all', 0);
  hits.push(...u.rows.slice(0, 6).map(r => ({ kind: 'user' as const, id: r.id, title: `${r.first} ${r.last}`.trim() || r.username, sub: `${r.username} · ${r.email}`, href: `/admin/users/${r.id}` })));
  if (!/^\d+$/.test(num)) {
    const { data: its } = await a.from('items').select('id, title').ilike('title', `%${term.replace(/[%,()]/g, '')}%`).limit(6);
    hits.push(...(its ?? []).map(r => ({ kind: 'item' as const, id: String(r.id), title: r.title, sub: `מודעה #${r.id}`, href: `/admin/items?q=${r.id}` })));
  }
  return hits.slice(0, 14);
}

/** Payments and paid bookings in a date range, as CSV that opens well in Excel (UTF-8 BOM). */
export async function financeExport(a: A, adminId: string, from: string, to: string) {
  const end = new Date(Date.parse(`${to}T23:59:59+02:00`)).toISOString(), start = new Date(Date.parse(`${from}T00:00:00+02:00`)).toISOString();
  const { data: pays } = await a.from('payments').select('id, booking_id, kind, status, amount_agorot, provider, provider_ref, created_at').gte('created_at', start).lte('created_at', end).order('created_at');
  const ids = [...new Set((pays ?? []).map(p => p.booking_id))];
  const { data: bks } = ids.length ? await a.from('bookings').select('id, status, during, price_agorot, renter_fee_agorot, owner_fee_agorot, vat_included_agorot, deposit_agorot, pay_owner_agorot, owner_id, renter_id, items(title)').in('id', ids) : { data: [] };
  const who = await people(a, (bks ?? []).flatMap(b => [b.owner_id, b.renter_id]));
  const ils = (ag: number) => (ag / 100).toFixed(2);
  const cell = (v: string | number) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['תאריך', 'מספר תשלום', 'מספר הזמנה', 'פריט', 'שוכר', 'בעל הפריט', 'סוג', 'סטטוס', 'ספק', 'בדיקה', 'סכום (₪)', 'מתוכו מע״מ (₪)', 'דמי תפעול שוכר (₪)', 'דמי תפעול משכיר (₪)', 'מחיר ההשכרה (₪)', 'שולם ישירות למשכיר (₪)', 'סטטוס הזמנה', 'תאריכי השכרה'];
  const lines = (pays ?? []).map(p => {
    const b = bks?.find(x => x.id === p.booking_id);
    const sign = p.kind === 'refund' ? -1 : 1;
    return [
      new Date(p.created_at).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' }), p.id, p.booking_id, (b?.items as unknown as { title: string })?.title ?? '',
      who.get(b?.renter_id ?? '')?.first ?? '', who.get(b?.owner_id ?? '')?.first ?? '', p.kind === 'refund' ? 'החזר' : 'חיוב', p.status, p.provider, p.provider === 'test' ? 'כן' : 'לא',
      ils(sign * p.amount_agorot), ils(sign * (b?.vat_included_agorot ?? 0)), ils(b?.renter_fee_agorot ?? 0), ils(b?.owner_fee_agorot ?? 0), ils(b?.price_agorot ?? 0), ils(b?.pay_owner_agorot ?? 0),
      b?.status ?? '', b ? `${firstDay(b.during)} – ${lastDay(b.during)}` : '',
    ].map(cell).join(',');
  });
  await log(a, adminId, 'export.finance', 'export', null, `${from} עד ${to}`, { rows: lines.length });
  return { csv: '﻿' + [head.join(','), ...lines].join('\r\n'), filename: `4rent-finance-${from}-to-${to}.csv`, rows: lines.length };
}

/** Owner cancellations are serious (strikes): tell the staff. Called from mailTransition's caller. */
export async function alertStaffOwnerCancel(id: number, base: string) {
  await mailStaff(`בעל פריט ביטל הזמנה מאושרת (#${id})`, `<p>בעל הפריט ביטל את הזמנה #${id} אחרי שאישר אותה. נרשמה לו נקודת אמינות.</p>`,
    `בעל הפריט ביטל את הזמנה #${id}.`, { title: 'ביטול של בעל פריט', cta: { label: 'להזמנה בניהול', href: `${base}/admin/bookings/${id}` }, dedupe: `owner-cancel:${id}` });
}
