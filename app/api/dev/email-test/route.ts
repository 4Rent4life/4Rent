// Sends one copy of EVERY email template, with sample data, to the staff
// addresses (ADMIN_EMAIL) only, subjects prefixed "[בדיקה]". Protected by the
// same secret as the scheduled job (header x-cron-key = CRON_SECRET).
// Answers with the result of each send, so a failing template shows up by name.
import { timingSafeEqual } from 'node:crypto';
import * as T from '@/lib/email-templates';
import { layout, sendTo } from '@/lib/mail';
import { admin } from '@/lib/server';

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function POST(req: Request) {
  const want = process.env.CRON_SECRET, got = req.headers.get('x-cron-key') ?? '';
  if (!want || !same(got, want)) return Response.json({ error: 'forbidden' }, { status: 403 });
  const to = (process.env.ADMIN_EMAIL ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (!to.length) return Response.json({ error: 'ADMIN_EMAIL is not set' }, { status: 500 });

  const base = new URL(req.url).origin;
  // a real photo for the item emails, if there is one
  const { data: ph } = await admin()?.from('item_photos').select('storage_path').eq('media_type', 'image').limit(1).maybeSingle() ?? { data: null };
  const cover = ph ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/item-photos/${ph.storage_path.split('/').map(encodeURIComponent).join('/')}` : null;

  const b: T.BookingData = {
    id: 0, first: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10), last: new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10),
    item_title: 'אוהל משפחתי ל-6 אנשים (דוגמה)', owner_name: 'עמרי', renter_name: 'נועה',
    price_agorot: 27000, deposit_agorot: 4050, pay_owner_agorot: 24975, request_message: 'היי! צריך את האוהל לטיול משפחתי בגליל. אפשר לאסוף ביום חמישי בערב?',
  };
  const it: T.ItemData = {
    id: 0, title: 'אוהל משפחתי ל-6 אנשים (דוגמה)', category: 'קמפינג וטיולים', price: '₪90 ליום', city: 'בני דרור',
    description: 'אוהל מרווח ל-6, נפתח בקלות. מגיע עם יתדות, פטיש ותיק נשיאה.', cover, photos: 3, videos: 1,
    publisher: { name: 'עמרי לייפר', username: 'omrilaifer', email: 'example@example.com', phone: '050-1234567' },
  };
  const link = `${base}/item/0`;
  const staff = T.staffNewItem(it, link);
  const held = T.staffHeldItem(it, link);
  const when = new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });

  const all: [string, T.Mail][] = [
    ['פריט חדש למנהלים', { subject: staff.subject, text: staff.text, html: layout(staff.title, staff.html, staff.cta) }],
    ['מודעה ממתינה לאישור (למנהלים)', { subject: held.subject, text: held.text, html: layout(held.title, held.html, held.cta) }],
    ['הפריט שלך באוויר', T.itemLive(it, 'עמרי', link, base)],
    ['בקשה חדשה לבעל הפריט', T.newRequest(b, 'עמרי', base)],
    ['תזכורת לבעל הפריט', T.reminder(b, 'עמרי', base, 17)],
    ['אושר (לשוכר)', T.approved(b, 'נועה', base)],
    ['נדחה (לשוכר)', T.declined(b, 'נועה', base)],
    ['הפריט הוזמן בינתיים (לשוכר)', T.bookedMeanwhile(b, 'נועה', base)],
    ['השוכר ביטל (לבעל הפריט)', T.cancelledByRenter(b, 'עמרי', base)],
    ['בעל הפריט ביטל (לשוכר)', T.cancelledByOwner(b, 'נועה', base)],
    ['הודעה חדשה בצ\'אט', T.newMessage(b, 'עמרי', base, 'נועה', 'מעולה, אז נתראה ביום חמישי ב-19:00. תודה!')],
    ['בקשה פגה (לשוכר)', T.expiredToRenter(b, 'נועה', base)],
    ['פספסת בקשה (לבעל הפריט)', T.expiredToOwner(b, 'עמרי', base)],
    ['תזכורת לדרג (לשוכר)', T.rateReminder(b, 'עמרי', base, true)],
    ['תזכורת לאשר תיעוד החזרה', T.handoverReminder(b, 'עמרי', base, 'return', true, 8)],
    ['הסיסמה שונתה', T.passwordChanged('עמרי', base, when)],
    ['קוד לשינוי שם משתמש', T.usernameCode('עמרי', '123456', 'omri.new')],
    ['שם המשתמש שונה', T.usernameChanged('עמרי', 'omri', 'omri.new', base, when)],
    ['ברוכים הבאים', T.welcome('עמרי', base)],
  ];

  const results: { email: string; to: string; ok: boolean; error?: string }[] = [];
  for (const [name, m] of all) {
    for (const addr of to) {
      const r = await sendTo(addr, { ...m, subject: `[בדיקה] ${m.subject}` });
      results.push({ email: name, to: addr, ok: r.ok, ...(r.error ? { error: r.error.slice(0, 300) } : {}) });
    }
  }
  return Response.json({ sent: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results });
}
