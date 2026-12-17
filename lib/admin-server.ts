// Server side of the admin area. Every call: a valid session of a user with
// profiles.is_admin, then the service role does the work. Every change, and every
// look at private data (contact details, chats, pickup photos), goes to admin_log.
// Speed: the lists come from one database call each (migration 15) and the
// overview runs all its queries at once; a short in-memory cache serves repeat
// calls from the same server instance.
import 'server-only';
import { revalidatePath } from 'next/cache';
import type {
  Attention, BookingAdminRow, BookingDetail, ChatView, EmailRow, ItemAction, ItemRow, LogRow, Note, Overview, Range, SearchHit,
  HandoverReportRow, IdStatus, ReportAction, ReportRow, UserAction, UserDetail, UserRow,
} from './admin-types';
import { bookingHref, itemHref, userHref } from './admin-types';
import { mailTransition } from './booking-server';
import { buildFinanceXlsx, type FinBooking, type FinPayment } from './finance-xlsx';
import { layout, mailStaff, sendTo } from './mail';
import { eraseAccount, restoreAccount } from './account-delete-server';
import { admin, esc } from './server';

type A = NonNullable<ReturnType<typeof admin>>;
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = (bucket: string, path: string | null | undefined) =>
  path ? `${URL_}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}` : null;
const isTestEmail = (e: string | null | undefined) => !!e && /\.test$/i.test(e);
/** Calendar day in Israel, "YYYY-MM-DD". */
const day = (d: Date | string) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export class AdminError extends Error { constructor(msg: string, public status = 400) { super(msg); } }

/** The signed-in admin behind this request. */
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
// The three lists (one call each, cached for a few seconds per server instance)
// ---------------------------------------------------------------------------
const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}
const forget = () => cache.clear();

type RU = { id: string; first_name: string | null; last_name: string | null; email: string | null; phone: string | null; city: string | null; avatar_path: string | null; created_at: string; last_sign_in_at: string | null; is_admin: boolean; verified: boolean; trusted: boolean; strikes: number; suspended: boolean; is_test: boolean; items: number; bookings: number };
type RI = { id: number; title: string; status: string; category: string; city: string; price_agorot: number; price_unit: string; views: number; is_featured: boolean; created_at: string; owner_id: string; owner_name: string; cover_path: string | null; bookings: number; is_test: boolean };
type RB = { id: number; status: BookingAdminRow['status']; first_day: string; last_day: string; created_at: string; expires_at: string | null; responded_at: string | null; paid_at: string | null; cancelled_at: string | null; picked_up_at: string | null; item_id: number; item_title: string; owner_id: string; owner_name: string | null; renter_id: string; renter_name: string | null; price_agorot: number; deposit_agorot: number; pay_owner_agorot: number; is_test: boolean };

async function rpcRows<T>(a: A, fn: string): Promise<T[]> {
  const { data, error } = await a.rpc(fn);
  if (error) throw new AdminError(`טעינת הנתונים נכשלה (${error.message})`, 500);
  return (data ?? []) as T[];
}
const allUsers = (a: A) => cached('users', 8000, async () => {
  const [rows, idv, exempt, docs, queue, past] = await Promise.all([
    rpcRows<RU>(a, 'admin_users'),
    a.from('identity_verifications').select('user_id, status'),
    a.from('identity_exempt').select('user_id'),
    a.from('identity_documents').select('user_id, document_number, document_type'),
    a.from('identity_review_queue').select('user_id, document_number, document_type, existing_user_id'),
    a.from('deleted_accounts').select('user_id, deleted_at, email, phone, blocked, erased_at'),
  ]);
  // past users: their real email and phone are kept aside (the account itself no longer has them)
  const gone = new Map((past.data ?? []).map(d => [d.user_id as string, d as { deleted_at: string; email: string | null; phone: string | null; blocked: boolean; erased_at: string | null }]));
  const idOf = new Map((idv.data ?? []).map(v => [v.user_id as string, v.status as IdStatus]));
  const ex = new Set((exempt.data ?? []).map(v => v.user_id as string));
  // the ID number Didit read: the stored one, or the one waiting for staff as a duplicate
  type Doc = { user_id: string; document_number: string | null; document_type: string | null };
  const docOf = new Map<string, Doc>();
  for (const d of [...((queue.data ?? []) as Doc[]), ...((docs.data ?? []) as Doc[])]) docOf.set(d.user_id, d);
  const dupOf = new Map((queue.data ?? []).map(q => [q.user_id as string, (q.existing_user_id as string | null) ?? null]));
  return rows.map((r): UserRow => { const g = gone.get(r.id); return {
    id: r.id, first: r.first_name ?? '', last: r.last_name ?? '', email: (g ? g.email : r.email) ?? '', phone: (g ? g.phone : r.phone) ?? '', city: r.city,
    avatar: pub('avatars', r.avatar_path), created_at: r.created_at, last_sign_in_at: r.last_sign_in_at, is_admin: r.is_admin, verified: r.verified,
    trusted: r.trusted, strikes: r.strikes, suspended: r.suspended, test: g ? !!g.email?.endsWith('.test') : r.is_test,
    deleted_at: g?.deleted_at ?? null, blocked: !!g?.blocked, erased_at: g?.erased_at ?? null, items: r.items, bookings: r.bookings,
    id_status: idOf.get(r.id) ?? 'unverified', id_exempt: ex.has(r.id),
    id_number: docOf.get(r.id)?.document_number ?? null, id_doc: docOf.get(r.id)?.document_type ?? null, id_dup_of: dupOf.get(r.id) ?? null,
  }; });
});
const allItems = (a: A) => cached('items', 8000, async () => (await rpcRows<RI>(a, 'admin_items')).map((r): ItemRow => ({
  id: r.id, title: r.title, status: r.status, category: r.category, city: r.city, price: r.price_agorot, unit: r.price_unit, views: r.views,
  featured: r.is_featured, created_at: r.created_at, owner_id: r.owner_id, owner: r.owner_name, cover: pub('item-photos', r.cover_path), bookings: r.bookings, test: r.is_test,
})));
type BRow = BookingAdminRow & { responded_at: string | null; cancelled_at: string | null; picked_up_at: string | null };
const allBookings = (a: A) => cached('bookings', 8000, async () => {
  // disputes: a return report the other side answered with "I don't agree" (the disagreeing side is the other one)
  const [rows, { data: dis }] = await Promise.all([rpcRows<RB>(a, 'admin_bookings'),
    a.from('handover_reports').select('booking_id, side, answered_at').eq('answer', 'disputed')]);
  const dispute = new Map((dis ?? []).map(d => [d.booking_id as number, { by: (d.side === 'owner' ? 'renter' : 'owner') as 'owner' | 'renter', at: (d.answered_at ?? '') as string }]));
  return rows.map((r): BRow => ({
  id: r.id, status: r.status, first_day: r.first_day, last_day: r.last_day, created_at: r.created_at, expires_at: r.expires_at,
  item_id: r.item_id, item: r.item_title, owner_id: r.owner_id, owner: r.owner_name ?? '', renter_id: r.renter_id, renter: r.renter_name ?? '',
  price: r.price_agorot, deposit: r.deposit_agorot, pay_owner: r.pay_owner_agorot, paid_at: r.paid_at, test: r.is_test,
  responded_at: r.responded_at, cancelled_at: r.cancelled_at, picked_up_at: r.picked_up_at, dispute: dispute.get(r.id) ?? null,
  }));
});

export const users = async (a: A) => allUsers(a);
export const items = async (a: A) => allItems(a);
export const bookings = async (a: A) => (await allBookings(a)).map(({ responded_at: _r, cancelled_at: _c, picked_up_at: _p, ...b }) => b);

// ---------------------------------------------------------------------------
// Emails: what was sent, what failed and why (in plain Hebrew)
// ---------------------------------------------------------------------------
const MAIL_KIND: [RegExp, string][] = [
  [/^request:/, 'בקשה חדשה (לבעל הפריט)'], [/^remind:/, 'תזכורת לבעל הפריט'], [/^approved:/, 'הבקשה אושרה (לשוכר)'],
  [/^declined:/, 'הבקשה נדחתה (לשוכר)'], [/^cancel-r:/, 'השוכר ביטל (לבעל הפריט)'], [/^cancel-o:/, 'בעל הפריט ביטל (לשוכר)'],
  [/^paid-owner:/, 'ההזמנה נסגרה (לבעל הפריט)'], [/^paid:/, 'התשלום התקבל (לשוכר)'], [/^msg:/, 'הודעה חדשה בצ\'אט'],
  [/^expired-owner:/, 'פספסת בקשה (לבעל הפריט)'], [/^expired:/, 'הבקשה פגה (לשוכר)'], [/^welcome:/, 'ברוכים הבאים'],
  [/^pwd:/, 'הסיסמה שונתה'], [/^live:/, 'הפריט באוויר (לבעל הפריט)'], [/^new-item/, 'פריט חדש (לצוות)'], [/^owner-cancel/, 'ביטול של בעל פריט (לצוות)'],
];
const mailKind = (key: string) => MAIL_KIND.find(([re]) => re.test(key))?.[1] ?? 'מייל';
function explainMailError(err: string | null): string | null {
  if (!err) return null;
  if (/534|535|application-specific|username and password not accepted|invalid login|auth/i.test(err)) return 'Gmail סירב להתחברות של חשבון השליחה. צריך לבדוק את סיסמת האפליקציה (SMTP_PASS) בהגדרות Netlify.';
  if (/not configured/i.test(err)) return 'האתר לא מוגדר לשליחת מיילים (חסרות הגדרות SMTP).';
  if (/ADMIN_EMAIL/i.test(err)) return 'לא הוגדרה כתובת מייל של הצוות (ADMIN_EMAIL) בהגדרות Netlify.';
  if (/quota|rate limit|too many|421|454|daily/i.test(err)) return 'חרגנו ממכסת השליחה של Gmail (בערך 500 מיילים ביום). השליחה תחזור לבד אחרי כמה שעות.';
  if (/550|553|recipient|no such user|does not exist|invalid address|mailbox/i.test(err)) return 'כתובת המייל של הנמען לא קיימת או לא תקינה. כדאי לבקש מהמשתמש לעדכן את המייל.';
  if (/timeout|timed out|ETIMEDOUT|ECONN|socket|network/i.test(err)) return 'תקלת תקשורת זמנית מול שרת המיילים. בדרך כלל מייל הבא כבר עובר.';
  return `שגיאה לא מוכרת: ${err.slice(0, 160)}`;
}
export async function emails(a: A, days: number): Promise<EmailRow[]> {
  const since = new Date(Date.now() - Math.min(Math.max(days, 1), 90) * 864e5).toISOString();
  const { data } = await a.from('notification_log').select('id, created_at, status, dedupe_key, error, user_id, profiles(first_name)')
    .eq('channel', 'email').gte('created_at', since).order('created_at', { ascending: false }).limit(1000);
  return (data ?? []).map(r => ({
    id: r.id, at: r.created_at, status: r.status as EmailRow['status'], kind: mailKind(r.dedupe_key), user_id: r.user_id,
    to: r.user_id ? ((r.profiles as unknown as { first_name: string } | null)?.first_name ?? 'משתמש') : 'צוות 4Rent',
    error: r.error, why: r.status === 'failed' ? explainMailError(r.error) : null,
  }));
}

// ---------------------------------------------------------------------------
// Reports from users (filed through the report_content function)
// ---------------------------------------------------------------------------
const REPORT_REASON: Record<string, string> = { misleading: 'מודעה מטעה', forbidden: 'פריט אסור', abusive: 'התנהגות פוגענית', other: 'אחר' };
export async function reports(a: A): Promise<ReportRow[]> {
  const { data } = await a.from('reports')
    .select('id, created_at, status, reason, details, reporter_id, item_id, reported_user_id, booking_id, reporter:profiles!reports_reporter_id_fkey(first_name), item:items(title), subject:profiles!reports_reported_user_id_fkey(first_name)')
    .order('created_at', { ascending: false }).limit(500);
  return (data ?? []).map(r => {
    const reporter = (r.reporter as unknown as { first_name: string } | null)?.first_name ?? 'משתמש';
    const item = (r.item as unknown as { title: string } | null)?.title;
    const subject = (r.subject as unknown as { first_name: string } | null)?.first_name;
    const [about, href] = r.item_id ? [`מודעה: ${item ?? '#' + r.item_id}`, itemHref(r.item_id)]
      : r.reported_user_id ? [`משתמש: ${subject ?? ''}`, userHref(r.reported_user_id)]
      : [`שיחה בהזמנה #${r.booking_id}`, bookingHref(r.booking_id!)];
    return { id: r.id, at: r.created_at, status: r.status as ReportRow['status'], reason: REPORT_REASON[r.reason] ?? r.reason, details: r.details, reporter, reporter_id: r.reporter_id, about, href };
  });
}
export async function reportAction(a: A, adminId: string, id: number, action: ReportAction) {
  const status = { review: 'in_review', resolve: 'resolved', dismiss: 'dismissed' }[action];
  if (!status) throw new AdminError('פעולה לא מוכרת');
  const { error } = await a.from('reports').update({ status }).eq('id', id);
  if (error) throw new AdminError(error.message);
  await log(a, adminId, `report.${action}`, 'report', id);
}

// ---------------------------------------------------------------------------
// Overview: everything in one round of parallel queries
// ---------------------------------------------------------------------------
export async function overview(a: A, range: Range): Promise<Overview> {
  const now = Date.now(), today = day(new Date());
  const [U, I, B, payRes, mailRes, jobs, handledRes] = await Promise.all([
    allUsers(a), allItems(a), allBookings(a),
    a.from('payments').select('kind, status, amount_agorot, provider, created_at').eq('status', 'succeeded'),
    a.from('notification_log').select('id, created_at, status, dedupe_key, error, user_id').eq('channel', 'email').gte('created_at', new Date(now - 7 * 864e5).toISOString()).order('created_at', { ascending: false }),
    a.rpc('admin_jobs').then(r => (r.data ?? []) as { started_at: string; status: string }[], () => []),
    a.from('admin_handled').select('key'),
  ]);
  const users = U.filter(u => !u.test && !u.deleted_at), itemsR = I.filter(i => !i.test), books = B.filter(b => !b.test);
  const pays = payRes.data ?? [], mails = mailRes.data ?? [];

  const earliest = [...users.map(u => u.created_at), ...itemsR.map(i => i.created_at), ...books.map(b => b.created_at)].sort()[0];
  const from = range ? addDays(today, -(range - 1)) : (earliest ? day(earliest) : today);
  const prevFrom = range ? addDays(from, -range) : null, prevTo = range ? addDays(from, -1) : null;
  const inP = (iso: string) => { const d = day(iso); return d >= from && d <= today; };
  const inPrev = (iso: string) => { if (!prevFrom || !prevTo) return false; const d = day(iso); return d >= prevFrom && d <= prevTo; };
  const sum = (rows: typeof pays) => rows.reduce((s, p) => s + (p.kind === 'refund' ? -1 : 1) * p.amount_agorot, 0);
  const real = pays.filter(p => p.provider !== 'test'), test = pays.filter(p => p.provider === 'test');

  const period = books.filter(b => inP(b.created_at));
  const funnel = {
    requested: period.length,
    approved: period.filter(b => !!b.responded_at && b.status !== 'declined').length,
    paid: period.filter(b => ['paid', 'picked_up', 'completed'].includes(b.status) || (!!b.paid_at && b.status.startsWith('cancelled'))).length,
    pickedUp: period.filter(b => ['picked_up', 'completed'].includes(b.status)).length,
  };

  const n = range || 90;
  const series = Array.from({ length: n }, (_, i) => {
    const d = addDays(today, -(n - 1 - i));
    return { day: d, bookings: books.filter(b => day(b.created_at) === d).length, users: users.filter(u => day(u.created_at) === d).length, items: itemsR.filter(it => day(it.created_at) === d).length };
  });

  const recent: Overview['recent'] = [
    ...users.slice(0, 30).map(u => ({ at: u.created_at, kind: 'user' as const, title: `${u.first} ${u.last}`.trim() || u.email, sub: 'נרשם לאתר', href: userHref(u.id) })),
    ...itemsR.slice(0, 30).map(it => ({ at: it.created_at, kind: 'item' as const, title: it.title, sub: `מודעה חדשה של ${it.owner}`, href: itemHref(it.id) })),
    ...books.slice(0, 30).map(b => ({ at: b.created_at, kind: 'booking' as const, title: b.item, sub: `${b.renter} ביקש לשכור מ${b.owner}`, href: bookingHref(b.id), amount: b.deposit + b.pay_owner })),
  ].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 10);

  const upcoming = books.filter(b => ['approved', 'paid'].includes(b.status) && b.first_day >= today)
    .sort((x, y) => x.first_day.localeCompare(y.first_day)).slice(0, 8)
    .map(b => ({ id: b.id, first_day: b.first_day, item: b.item, renter: b.renter, owner: b.owner, status: b.status, amount: b.deposit + b.pay_owner }));

  const hoursLeft = (iso: string | null) => { if (!iso) return ''; const h = Math.max(0, Math.round((Date.parse(iso) - now) / 36e5)); return h < 1 ? 'פגה בתוך שעה' : `פגה בעוד ${h} שע׳`; };
  // cases an admin marked as handled ("טופל") stop counting
  const handled = new Set((handledRes.data ?? []).map(r => r.key as string));
  const open = (k: string) => !handled.has(k);
  const waiting = books.filter(b => b.status === 'requested' && open(`waiting:${b.id}`)).sort((x, y) => (x.expires_at ?? '').localeCompare(y.expires_at ?? ''));
  const unpaid = books.filter(b => b.status === 'approved' && b.responded_at && now - Date.parse(b.responded_at) > 864e5 && open(`unpaid:${b.id}`));
  const ownerCancels = books.filter(b => b.status === 'cancelled_by_owner' && b.cancelled_at && now - Date.parse(b.cancelled_at) < 7 * 864e5 && open(`cancel:${b.id}`));
  const disputes = books.filter(b => b.dispute && open(`dispute:${b.id}`)).sort((x, y) => y.dispute!.at.localeCompare(x.dispute!.at));
  const failed = mails.filter(m => m.status === 'failed' && open(`mail:${m.id}`));
  const suspended = U.filter(u => u.suspended && !u.deleted_at);
  const nameOf = new Map(U.map(u => [u.id, u.first]));
  const attention: Attention[] = [
    { key: 'waiting', label: 'בקשות שמחכות לתשובה', count: waiting.length, href: '/admin/bookings?f.status=requested', keys: waiting.map(b => `waiting:${b.id}`),
      explain: 'בעל הפריט עוד לא ענה. אחרי 24 שעות בלי תשובה הבקשה פגה והשוכר הולך למקום אחר, אז כדאי לתת דחיפה קטנה.',
      items: waiting.slice(0, 5).map(b => ({ key: `waiting:${b.id}`, title: b.item, sub: `${b.renter} מחכה לתשובה מ${b.owner}`, href: bookingHref(b.id), tag: hoursLeft(b.expires_at) })) },
    { key: 'unpaid', label: 'אושרו ולא שולמו (יותר מיום)', count: unpaid.length, href: '/admin/bookings?f.status=approved', keys: unpaid.map(b => `unpaid:${b.id}`),
      explain: 'בעל הפריט אישר, אבל השוכר עוד לא שילם את דמי השריון. כל עוד התשלום באתר במצב בדיקה, זה צפוי.',
      items: unpaid.slice(0, 5).map(b => ({ key: `unpaid:${b.id}`, title: b.item, sub: `${b.renter} ← ${b.owner}`, href: bookingHref(b.id) })) },
    { key: 'ownerCancels', label: 'ביטולים של בעלי פריטים (7 ימים)', count: ownerCancels.length, href: '/admin/bookings?f.status=cancelled_by_owner', keys: ownerCancels.map(b => `cancel:${b.id}`),
      explain: 'בעל הפריט ביטל אחרי שאישר. השוכר נשאר בלי הפריט, ולבעל הפריט נרשמה נקודת אמינות. כדאי לבדוק מה קרה.',
      items: ownerCancels.slice(0, 5).map(b => ({ key: `cancel:${b.id}`, title: b.item, sub: `${b.owner} ביטל ל${b.renter}`, href: bookingHref(b.id) })) },
    { key: 'disputes', label: 'מחלוקות על החזרה', count: disputes.length, href: '/admin/bookings?f.status=disputed', keys: disputes.map(b => `dispute:${b.id}`),
      explain: 'אחד הצדדים לא מסכים עם התיעוד של השני בהחזרה. 4Rent לא מכריעה, אבל כדאי להסתכל על התמונות ולהחליט אם לפנות אליהם.',
      items: disputes.slice(0, 5).map(b => ({ key: `dispute:${b.id}`, title: b.item, sub: `${b.dispute!.by === 'owner' ? b.owner : b.renter} לא מסכים/ה עם התיעוד של ${b.dispute!.by === 'owner' ? b.renter : b.owner}`, href: bookingHref(b.id) })) },
    { key: 'failedMails', label: 'מיילים שלא נשלחו (7 ימים)', count: failed.length, href: '/admin/emails?status=failed', keys: failed.map(m => `mail:${m.id}`),
      explain: 'מיילים שהאתר ניסה לשלוח ולא הצליח, כך שהמשתמש לא קיבל את ההודעה. ליד כל אחד כתובה הסיבה.',
      items: failed.slice(0, 5).map(m => ({ key: `mail:${m.id}`, title: mailKind(m.dedupe_key), sub: `${m.user_id ? nameOf.get(m.user_id) ?? 'משתמש' : 'צוות 4Rent'} · ${explainMailError(m.error)}`, href: '/admin/emails?status=failed' })) },
    { key: 'suspended', label: 'משתמשים מושעים', count: suspended.length, href: '/admin/users?f.status=suspended', keys: [],
      explain: 'לא יכולים להתחבר, והמודעות שלהם מוסתרות. אפשר לבטל השעיה מכרטיס המשתמש.',
      items: suspended.slice(0, 5).map(u => ({ title: `${u.first} ${u.last}`.trim(), sub: u.email, href: userHref(u.id) })) },
  ];

  return {
    range, period: { from, to: today, prevFrom, prevTo },
    kpi: {
      fees: { value: sum(real.filter(p => inP(p.created_at))), prev: range ? sum(real.filter(p => inPrev(p.created_at))) : null, test: sum(test.filter(p => inP(p.created_at))) },
      bookings: { value: period.length, prev: range ? books.filter(b => inPrev(b.created_at)).length : null },
      users: { value: users.filter(u => inP(u.created_at)).length, prev: range ? users.filter(u => inPrev(u.created_at)).length : null, total: users.length },
      items: { value: itemsR.filter(i => inP(i.created_at)).length, prev: range ? itemsR.filter(i => inPrev(i.created_at)).length : null, active: itemsR.filter(i => i.status === 'active').length },
    },
    funnel, series, recent, upcoming, attention,
    health: {
      jobAt: jobs[0]?.started_at ?? null, jobOk: jobs[0] ? jobs[0].status === 'succeeded' : null,
      mailsSent24h: mails.filter(m => m.status === 'sent' && now - Date.parse(m.created_at) < 864e5).length,
      mailsFailed24h: mails.filter(m => m.status === 'failed' && now - Date.parse(m.created_at) < 864e5).length,
    },
    generatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// One user
// ---------------------------------------------------------------------------
export async function userDetail(a: A, adminId: string, id: string): Promise<UserDetail> {
  const [U, I, B, ppRes, authRes, noteList, logList] = await Promise.all([
    allUsers(a), allItems(a), allBookings(a),
    a.from('profile_private').select('marketing_opt_in_at, terms_accepted_at, email_verified_at').eq('user_id', id).maybeSingle(),
    a.auth.admin.getUserById(id).catch(() => ({ data: { user: null } })),
    notes(a, 'user', id), logFor(a, 'user', id),
    log(a, adminId, 'user.view_private', 'user', id),
  ]);
  const row = U.find(u => u.id === id);
  if (!row) throw new AdminError('המשתמש לא נמצא', 404);
  const pp = ppRes.data;
  return {
    user: { ...row, marketing: !!pp?.marketing_opt_in_at, terms_at: pp?.terms_accepted_at ?? null, email_verified: !!pp?.email_verified_at,
      banned_until: (authRes.data.user as { banned_until?: string } | null)?.banned_until ?? null },
    items: I.filter(i => i.owner_id === id),
    bookings: B.filter(b => b.owner_id === id || b.renter_id === id).slice(0, 100),
    notes: noteList, log: logList,
  };
}

export async function userAction(a: A, adminId: string, id: string, action: UserAction) {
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
    case 'idExempt': {
      const { error } = await a.from('identity_exempt').upsert({ user_id: id, added_by: adminId }, { onConflict: 'user_id' });
      if (error) throw new AdminError(error.message);
      break;
    }
    case 'idUnexempt': {
      const { error } = await a.from('identity_exempt').delete().eq('user_id', id);
      if (error) throw new AdminError(error.message);
      break;
    }
    case 'idApprove': case 'idReject': {    // a duplicate ID number waiting in identity_review_queue
      const { error } = await a.rpc(action === 'idApprove' ? 'approve_duplicate_identity' : 'reject_duplicate_identity', { uid: id });
      if (error) throw new AdminError(/review queue/.test(error.message) ? 'המשתמש לא מחכה לאישור ידני' : error.message);
      break;
    }
    case 'restore': case 'erase': {       // a deleted account
      const error = await (action === 'restore' ? restoreAccount : eraseAccount)(a, id);
      if (error) throw new AdminError(error);
      break;
    }
    case 'makeAdmin': await upd({ is_admin: true }); break;
    case 'removeAdmin': await upd({ is_admin: false }); break;
    default: throw new AdminError('פעולה לא מוכרת');
  }
  await log(a, adminId, `user.${action}`, 'user', id, '', details);
  forget();
  revalidatePath('/', 'layout');
}

/** "טופל": the cases stop counting in "דורש טיפול" (kept, with who and when). */
export async function markHandled(a: A, adminId: string, keys: string[], note: string) {
  const list = [...new Set(keys.filter(k => /^(waiting|unpaid|cancel|dispute|mail):\d{1,18}$/.test(k)))].slice(0, 200);
  if (!list.length) throw new AdminError('אין מה לסמן');
  const { error } = await a.from('admin_handled').upsert(list.map(key => ({ key, admin_id: adminId, note: note.slice(0, 500) })), { onConflict: 'key' });
  if (error) throw new AdminError(error.message);
  await log(a, adminId, 'attention.handled', 'system', null, note, { keys: list });
}

/** Set a user's city (profiles.city_id) by locality name; logged with the old and new city. */
export async function setUserCity(a: A, adminId: string, id: string, city: string) {
  const name = city.trim();
  const [{ data: c }, { data: before }] = await Promise.all([
    name ? a.from('cities').select('id, name_he').eq('name_he', name).maybeSingle() : Promise.resolve({ data: null }),
    a.from('profiles').select('city_id, cities(name_he)').eq('id', id).maybeSingle(),
  ]);
  if (name && !c) throw new AdminError('היישוב לא נמצא. בחרו יישוב מהרשימה.');
  if (!before) throw new AdminError('המשתמש לא נמצא', 404);
  const { error } = await a.from('profiles').update({ city_id: c?.id ?? null }).eq('id', id);
  if (error) throw new AdminError(error.message);
  const from = (before.cities as unknown as { name_he: string } | null)?.name_he ?? null;
  await log(a, adminId, 'user.setCity', 'user', id, '', { from, to: c?.name_he ?? null });
  forget();
}

export async function messageUser(a: A, adminId: string, id: string, subject: string, body: string) {
  if (!subject.trim() || !body.trim()) throw new AdminError('צריך נושא ותוכן');
  const { data: pp } = await a.from('profile_private').select('email').eq('user_id', id).maybeSingle();
  if (!pp?.email || isTestEmail(pp.email)) throw new AdminError('למשתמש אין כתובת מייל אמיתית');
  const html = layout(subject, `<p>${esc(body).replace(/\n/g, '<br>')}</p>`, undefined, 'המייל נשלח מצוות 4Rent. אפשר להשיב אליו.');
  const r = await sendTo(pp.email, { subject, html, text: body });
  if (!r.ok) throw new AdminError(`המייל לא נשלח. ${explainMailError(r.error ?? '') ?? ''}`);
  await log(a, adminId, 'user.message', 'user', id, subject, { body: body.slice(0, 2000) });
}

// ---------------------------------------------------------------------------
// Listings and bookings
// ---------------------------------------------------------------------------
export async function itemAction(a: A, adminId: string, id: number, action: ItemAction) {
  const v: Record<ItemAction, Record<string, unknown>> = {
    pause: { status: 'paused' }, activate: { status: 'active' }, remove: { status: 'removed' }, feature: { is_featured: true }, unfeature: { is_featured: false },
  };
  if (!v[action]) throw new AdminError('פעולה לא מוכרת');
  const { error } = await a.from('items').update(v[action]).eq('id', id);
  if (error) throw new AdminError(error.message);
  await log(a, adminId, `item.${action}`, 'item', id);
  forget();
  revalidatePath('/', 'layout');
}

export async function bookingDetail(a: A, id: number): Promise<BookingDetail> {
  const [B, U, bRes, payRes, repRes, noteList, logList] = await Promise.all([
    allBookings(a), allUsers(a),
    a.from('bookings').select('*').eq('id', id).maybeSingle(),
    a.from('payments').select('id, kind, status, amount_agorot, provider, created_at').eq('booking_id', id).order('created_at'),
    a.from('handover_reports').select('stage, side, submitted_at, no_media, note, outcome, answer, answer_note, answered_at').eq('booking_id', id).order('submitted_at'),
    notes(a, 'booking', String(id)), logFor(a, 'booking', String(id)),
  ]);
  const b = bRes.data, row = B.find(x => x.id === id);
  if (!b || !row) throw new AdminError('ההזמנה לא נמצאה', 404);
  const { data: ip } = await a.from('item_private').select('pickup_address').eq('item_id', b.item_id).maybeSingle();
  const o = U.find(u => u.id === b.owner_id), r = U.find(u => u.id === b.renter_id);
  const { responded_at: _r, cancelled_at: _c, picked_up_at: _p, ...base } = row;
  return {
    booking: {
      ...base, request_message: b.request_message, owner_fee: b.owner_fee_agorot, renter_fee: b.renter_fee_agorot, vat: b.vat_included_agorot, units: b.units,
      responded_at: b.responded_at, picked_up_at: b.picked_up_at, completed_at: b.completed_at, cancelled_at: b.cancelled_at,
      terms_renter_at: b.terms_renter_at, terms_owner_at: b.terms_owner_at,
      owner_payment_sent_at: b.owner_payment_sent_at, owner_payment_received_at: b.owner_payment_received_at,
      owner_phone: o?.phone ?? '', renter_phone: r?.phone ?? '', owner_email: o?.email ?? '', renter_email: r?.email ?? '', pickup_address: ip?.pickup_address ?? '',
    },
    payments: (payRes.data ?? []).map(p => ({ id: p.id, kind: p.kind, status: p.status, amount: p.amount_agorot, provider: p.provider, created_at: p.created_at })),
    reports: (repRes.data ?? []) as HandoverReportRow[],
    notes: noteList, log: logList,
  };
}

/** The chat and handover photos of one booking. Always logged. */
export async function bookingChat(a: A, adminId: string, id: number): Promise<ChatView> {
  const [bRes, U, msgRes, mediaRes] = await Promise.all([
    a.from('bookings').select('owner_id, renter_id').eq('id', id).maybeSingle(), allUsers(a),
    a.from('booking_messages').select('id, sender_id, body, created_at').eq('booking_id', id).order('created_at'),
    a.from('booking_media').select('id, uploader_id, storage_path, media_type, created_at, stage, taken_at, lat, lon, accuracy_m').eq('booking_id', id).order('created_at'),
  ]);
  const b = bRes.data;
  if (!b) throw new AdminError('ההזמנה לא נמצאה', 404);
  const nm = (uid: string) => `${U.find(u => u.id === uid)?.first ?? ''}${uid === b.owner_id ? ' (בעל הפריט)' : ' (שוכר)'}`;
  const sideOf = (uid: string): 'owner' | 'renter' => (uid === b.owner_id ? 'owner' : 'renter');
  const media = mediaRes.data ?? [];
  const [signed] = await Promise.all([
    media.length ? a.storage.from('handover').createSignedUrls(media.map(m => m.storage_path), 1800).then(r => r.data ?? []) : Promise.resolve([]),
    log(a, adminId, 'booking.view_chat', 'booking', id),
  ]);
  return {
    messages: (msgRes.data ?? []).map(m => ({ id: m.id, sender: nm(m.sender_id), body: m.body, created_at: m.created_at })),
    media: media.map(m => ({ id: m.id, uploader: nm(m.uploader_id), side: sideOf(m.uploader_id), url: signed.find(s => s.path === m.storage_path)?.signedUrl ?? '', type: m.media_type as 'image' | 'video', created_at: m.created_at,
      stage: m.stage as 'pickup' | 'return', taken_at: m.taken_at as string | null, lat: m.lat as number | null, lon: m.lon as number | null, accuracy_m: m.accuracy_m as number | null })),
  };
}

export async function bookingCancel(a: A, adminId: string, id: number, side: 'owner' | 'renter', base: string) {
  const to = side === 'owner' ? 'cancelled_by_owner' : 'cancelled_by_renter';
  const { error } = await a.rpc('booking_transition', { p_booking_id: id, p_to: to });   // as the system
  if (error) throw new AdminError(error.message);
  await log(a, adminId, 'booking.cancel', 'booking', id, '', { as: to });
  forget();
  try { await mailTransition(id, to, base); } catch (e) { console.error('admin cancel mail', e); }
}

/** Staff paid a waiting refund back themselves (no payment provider does it yet). */
export async function refundDone(a: A, adminId: string, paymentId: number) {
  const { data, error } = await a.from('payments').update({ status: 'succeeded' })
    .eq('id', paymentId).eq('kind', 'refund').eq('status', 'pending').select('booking_id, amount_agorot');
  if (error) throw new AdminError('העדכון לא נשמר. רעננו את העמוד ונסו שוב.');
  if (!data?.length) throw new AdminError('ההחזר הזה כבר לא ממתין. רעננו את העמוד.');
  await log(a, adminId, 'booking.refund_done', 'booking', data[0].booking_id, '', { payment: paymentId, agorot: data[0].amount_agorot });
  forget();
}

// ---------------------------------------------------------------------------
// Notes, log, search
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
export async function adminLog(a: A): Promise<LogRow[]> {
  const { data } = await a.from('admin_log').select('id, created_at, admin_id, action, target_type, target_id, reason').order('created_at', { ascending: false }).limit(1000);
  const rows = data ?? [];
  const userTargets = rows.filter(r => r.target_type === 'user').map(r => r.target_id);
  const [n, U] = await Promise.all([authorNames(a, rows.map(r => r.admin_id)), userTargets.length ? allUsers(a) : Promise.resolve([] as UserRow[])]);
  return rows.map(r => {
    const u = r.target_type === 'user' ? U.find(x => x.id === r.target_id) : null;
    return {
      id: r.id, at: r.created_at, admin: n.get(r.admin_id ?? '') ?? '', action: r.action, target_type: r.target_type, target_id: r.target_id, reason: r.reason,
      target_label: u ? `${u.first} ${u.last}`.trim() : undefined,
    };
  });
}

export async function search(a: A, q: string): Promise<SearchHit[]> {
  const term = q.trim().toLowerCase();
  if (term.length < 2) return [];
  const [U, I, B] = await Promise.all([allUsers(a), allItems(a), allBookings(a)]);
  const num = term.replace(/^#/, ''), digits = term.replace(/\D/g, '').replace(/^0/, '972'), idDigits = term.replace(/\D/g, '');
  const hits: SearchHit[] = [];
  if (/^\d+$/.test(num)) {
    const b = B.find(x => String(x.id) === num), it = I.find(x => String(x.id) === num);
    if (b) hits.push({ kind: 'booking', id: String(b.id), title: `הזמנה #${b.id}`, sub: `${b.item} · ${b.renter} ← ${b.owner}`, href: bookingHref(b.id) });
    if (it) hits.push({ kind: 'item', id: String(it.id), title: it.title, sub: `מודעה #${it.id} · ${it.owner}`, href: itemHref(it.id) });
  }
  const has = (s: string) => s.toLowerCase().includes(term);
  hits.push(...U.filter(u => has(`${u.first} ${u.last}`) || has(u.email) || (digits.length >= 4 && u.phone.includes(digits)) || (idDigits.length >= 5 && !!u.id_number?.includes(idDigits))).slice(0, 6)
    .map(u => ({ kind: 'user' as const, id: u.id, title: `${u.first} ${u.last}${u.deleted_at ? ' (חשבון שנמחק)' : ''}`.trim() || u.email, sub: idDigits.length >= 5 && u.id_number?.includes(idDigits) ? `${u.email} · ת״ז ${u.id_number}` : u.email, href: userHref(u.id) })));
  hits.push(...I.filter(i => has(i.title)).slice(0, 6).map(i => ({ kind: 'item' as const, id: String(i.id), title: i.title, sub: `מודעה #${i.id} · ${i.owner}`, href: itemHref(i.id) })));
  return hits.slice(0, 14);
}

// ---------------------------------------------------------------------------
// Excel report for the accountant (the file itself: lib/finance-xlsx.ts)
// ---------------------------------------------------------------------------
export async function financeExport(a: A, adminId: string, adminName: string, from: string, to: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) throw new AdminError('טווח תאריכים לא תקין');
  const start = new Date(`${from}T00:00:00+02:00`).toISOString(), end = new Date(`${to}T23:59:59+03:00`).toISOString();
  const { data: pays } = await a.from('payments').select('id, booking_id, kind, status, amount_agorot, provider, created_at').gte('created_at', start).lte('created_at', end).order('created_at');
  const ids = [...new Set((pays ?? []).map(p => p.booking_id))];
  const [bRes, U] = await Promise.all([
    ids.length ? a.from('bookings').select('id, status, during, price_agorot, renter_fee_agorot, owner_fee_agorot, vat_included_agorot, deposit_agorot, pay_owner_agorot, owner_id, renter_id, items(title)').in('id', ids) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    allUsers(a),
  ]);
  const name = (id: unknown) => { const u = U.find(x => x.id === id); return u ? `${u.first} ${u.last}`.trim() : ''; };
  const bookingsData: FinBooking[] = ((bRes.data ?? []) as Record<string, unknown>[]).map(b => ({
    id: b.id as number, status: b.status as string, during: b.during as string, price_agorot: b.price_agorot as number,
    renter_fee_agorot: b.renter_fee_agorot as number, owner_fee_agorot: b.owner_fee_agorot as number, vat_included_agorot: b.vat_included_agorot as number,
    deposit_agorot: b.deposit_agorot as number, pay_owner_agorot: b.pay_owner_agorot as number,
    owner: name(b.owner_id), renter: name(b.renter_id), title: (b.items as { title?: string } | null)?.title ?? '',
  }));
  const r = await buildFinanceXlsx({ from, to, adminName, payments: (pays ?? []) as FinPayment[], bookings: bookingsData });
  await log(a, adminId, 'export.finance', 'export', null, `${from} עד ${to}`, { rows: r.rows });
  return { base64: r.buffer.toString('base64'), filename: `4Rent-דוח-כספים-${from}-עד-${to}.xlsx`, rows: r.rows, real: r.real, test: r.test };
}

/** Owner cancellations are serious (strikes): tell the staff. */
export async function alertStaffOwnerCancel(id: number, base: string) {
  await mailStaff(`בעל פריט ביטל הזמנה מאושרת (#${id})`, `<p>בעל הפריט ביטל את הזמנה #${id} אחרי שאישר אותה. נרשמה לו נקודת אמינות.</p>`,
    `בעל הפריט ביטל את הזמנה #${id}.`, { title: 'ביטול של בעל פריט', cta: { label: 'להזמנה בניהול', href: `${base}${bookingHref(id)}` }, dedupe: `owner-cancel:${id}` });
}

