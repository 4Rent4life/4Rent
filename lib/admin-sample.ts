// DEV ONLY: made-up data for the admin pages (?sample=1 on local development),
// so the design can be reviewed without real accounts. Never used on the site.
import type { BookingAdminRow, BookingDetail, ChatView, EmailRow, ItemRow, LogRow, Overview, SearchHit, UserDetail, UserRow } from './admin-types';

const D = (days: number, h = 10) => new Date(Date.now() - days * 864e5 - h * 36e5).toISOString();
const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const NAMES = ['נועה', 'איתי', 'מאיה', 'יונתן', 'תמר', 'עומר', 'שירה', 'אלון', 'רוני', 'דניאל', 'יעל', 'גיא'];
const LAST = ['כהן', 'לוי', 'מזרחי', 'פרץ', 'ביטון', 'אברהם', 'פרידמן', 'שפירא', 'גולן', 'אדלר', 'רוזן', 'בן דוד'];
const CITIES = ['תל אביב', 'חיפה', 'ירושלים', 'רמת גן', 'פתח תקווה', 'נתניה', 'מודיעין', 'באר שבע'];
const CATS = ['קמפינג וטיולים', 'כלי עבודה', 'צילום ורחפנים', 'אירועים ומסיבות', 'תינוקות וילדים', 'ספורט ואופניים', 'כלי עבודה', 'כלי נגינה', 'נסיעות ומזוודות', 'סקי וחורף'];
const TITLES = ['אוהל משפחתי ל-6', 'מקדחה רוטטת Makita', 'מצלמת Sony A7 III', 'רמקול JBL PartyBox', 'עגלת תאומים', 'סאפ מתנפח', 'גנרטור שקט', 'קלידים 61 קלידים', 'מנשא אופניים', 'ציוד סקי מלא'];
const STATUSES = ['requested', 'approved', 'paid', 'picked_up', 'completed', 'declined', 'expired', 'cancelled_by_renter', 'requested', 'paid'] as const;

const users: UserRow[] = NAMES.map((n, i) => ({
  id: `u${i}`, first: n, last: LAST[i], username: `${['noa', 'itay', 'maya', 'yoni', 'tamar', 'omer', 'shira', 'alon', 'roni', 'dani', 'yael', 'guy'][i]}${i * 7}`,
  email: `user${i}@gmail.com`, phone: `97250${1000000 + i * 37311}`, city: CITIES[i % CITIES.length], avatar: null,
  created_at: D(i * 3 + 1), last_sign_in_at: i === 11 ? null : D(i % 4, 2 + i), is_admin: i === 5, verified: i % 3 === 0, trusted: i % 4 === 0,
  strikes: i === 7 ? 1 : 0, suspended: i === 9, test: false, items: (i * 5) % 4, bookings: (i * 3) % 6,
  id_status: (['approved', 'unverified', 'approved', 'in_review', 'unverified', 'approved', 'declined', 'pending', 'unverified', 'approved', 'unverified', 'unverified'] as const)[i], id_exempt: i === 4,
  id_number: [0, 2, 3, 5, 9].includes(i) ? `0${String(31234560 + i * 1111)}`.slice(-9) : null, id_doc: [0, 2, 3, 5, 9].includes(i) ? 'Identity Card' : null, id_dup_of: null,
}));
const items: ItemRow[] = TITLES.map((t, i) => ({
  id: 100 + i, title: t, status: i === 3 ? 'paused' : i === 8 ? 'removed' : 'active', category: CATS[i],
  city: CITIES[i % CITIES.length], price: [9000, 6000, 25000, 18000, 7000, 12000, 15000, 6000, 7000, 22000][i], unit: i === 3 ? 'week' : 'day', views: 40 + i * 53, featured: i % 4 === 0,
  created_at: D(i * 2 + 1), owner_id: `u${i % 12}`, owner: `${NAMES[i % 12]} ${LAST[i % 12]}`, cover: null, bookings: (i * 2) % 5, test: false,
}));
const bookings: BookingAdminRow[] = Array.from({ length: 18 }, (_, i) => {
  const price = items[i % 10].price * (1 + (i % 3));
  const status = STATUSES[i % STATUSES.length];
  return {
    id: 2000 + i, status, first_day: day((i % 9) - 3), last_day: day((i % 9) - 1), created_at: D(i % 6, i), expires_at: status === 'requested' ? new Date(Date.now() + (3 + i) * 36e5).toISOString() : null,
    item_id: items[i % 10].id, item: items[i % 10].title, owner_id: items[i % 10].owner_id, owner: NAMES[i % 12], renter_id: `u${(i + 3) % 12}`, renter: NAMES[(i + 3) % 12],
    price, deposit: Math.round(price * 0.15), pay_owner: Math.round(price * 0.925), paid_at: ['paid', 'picked_up', 'completed'].includes(status) ? D(i) : null, test: false,
    dispute: status === 'completed' && i % 2 === 0 ? { by: 'owner' as const, at: D(0, 2) } : null,
  };
});
const log: LogRow[] = [
  { id: 1, at: D(0, 1), admin: 'עמרי', action: 'user.suspend', target_type: 'user', target_id: 'u9', target_label: 'דניאל אדלר', reason: 'פרסם פריטים אסורים' },
  { id: 2, at: D(0, 3), admin: 'עומר', action: 'item.feature', target_type: 'item', target_id: '100', reason: 'פריט פופולרי לקראת החגים' },
  { id: 3, at: D(1, 2), admin: 'עמרי', action: 'booking.view_chat', target_type: 'booking', target_id: '2003', reason: 'פנייה של השוכר על מצב הפריט' },
  { id: 4, at: D(2, 5), admin: 'עומר', action: 'export.finance', target_type: 'export', target_id: null, reason: '2026-11-01 עד 2026-11-30' },
];
const KINDS = ['בקשה חדשה (לבעל הפריט)', 'הבקשה אושרה (לשוכר)', 'הודעה חדשה בצ\'אט', 'ברוכים הבאים', 'תזכורת לבעל הפריט', 'פריט חדש (לצוות)'];
const emails: EmailRow[] = Array.from({ length: 24 }, (_, i) => ({
  id: i + 1, at: D(i % 9, i), status: i === 4 || i === 13 ? 'failed' : 'sent', kind: KINDS[i % KINDS.length], to: i % 6 === 5 ? 'צוות 4Rent' : NAMES[i % 12], user_id: i % 6 === 5 ? null : `u${i % 12}`,
  error: i === 4 ? '534-5.7.9 Application-specific password required' : i === 13 ? '550 5.1.1 The email account that you tried to reach does not exist' : null,
  why: i === 4 ? 'Gmail סירב להתחברות של חשבון השליחה. צריך לבדוק את סיסמת האפליקציה (SMTP_PASS) בהגדרות Netlify.' : i === 13 ? 'כתובת המייל של הנמען לא קיימת או לא תקינה. כדאי לבקש מהמשתמש לעדכן את המייל.' : null,
}));

export function sample(op: string, args: Record<string, unknown>): unknown {
  switch (op) {
    case 'overview': {
      const range = (Number(args.range) || 0) as Overview['range'];
      const len = range || 90;
      const series = Array.from({ length: len }, (_, i) => ({
        day: day(i - len + 1), bookings: Math.round(3 + 4 * Math.sin(i / 3) ** 2 + (i % 5)), users: Math.round(2 + 3 * Math.cos(i / 4) ** 2), items: Math.round(1 + 2 * Math.sin(i / 5) ** 2),
      }));
      const r = range || 30;
      const o: Overview = {
        range, period: { from: range ? day(-(r - 1)) : day(-200), to: day(0), prevFrom: range ? day(-(2 * r - 1)) : null, prevTo: range ? day(-r) : null },
        kpi: { fees: { value: 1284050, prev: range ? 1032000 : null, test: 40500 }, bookings: { value: 142, prev: range ? 118 : null }, users: { value: 87, prev: range ? 95 : null, total: 1240 }, items: { value: 54, prev: range ? 41 : null, active: 386 } },
        funnel: { requested: 142, approved: 108, paid: 91, pickedUp: 77 }, series,
        recent: [
          { at: D(0, 0.2), kind: 'booking', title: 'מצלמת Sony A7 III', sub: 'מאיה ביקשה לשכור מאיתי', href: '/admin/bookings?id=2002', amount: 55000 },
          { at: D(0, 0.8), kind: 'user', title: 'שירה פרידמן', sub: 'נרשמה לאתר', href: '/admin/users?id=u6' },
          { at: D(0, 1.5), kind: 'item', title: 'סאפ מתנפח', sub: 'מודעה חדשה של רוני גולן', href: '/admin/items?q=105' },
          { at: D(0, 3), kind: 'booking', title: 'אוהל משפחתי ל-6', sub: 'דניאל ביקש לשכור מנועה', href: '/admin/bookings?id=2000', amount: 29025 },
          { at: D(0, 5), kind: 'booking', title: 'רמקול JBL PartyBox', sub: 'יעל ביקשה לשכור מגיא', href: '/admin/bookings?id=2003', amount: 19350 },
          { at: D(1, 1), kind: 'user', title: 'אלון שפירא', sub: 'נרשם לאתר', href: '/admin/users?id=u7' },
        ],
        upcoming: bookings.filter(b => ['approved', 'paid'].includes(b.status)).slice(0, 5).map((b, i) => ({ id: b.id, first_day: day(1 + i), item: b.item, renter: b.renter, owner: b.owner, status: b.status, amount: b.deposit + b.pay_owner })),
        attention: [
          { key: 'waiting', keys: ['waiting:1', 'waiting:2', 'waiting:3'], label: 'בקשות שמחכות לתשובה', count: 3, href: '/admin/bookings?f.status=requested', explain: 'בעל הפריט עוד לא ענה. אחרי 24 שעות בלי תשובה הבקשה פגה והשוכר הולך למקום אחר, אז כדאי לתת דחיפה קטנה.',
            items: [{ key: 'waiting:1', title: 'מצלמת Sony A7 III', sub: 'מאיה מחכה לתשובה מאיתי', href: '/admin/bookings?id=2002', tag: 'פגה בעוד 3 שע׳' }, { key: 'waiting:2', title: 'סאפ מתנפח', sub: 'יונתן מחכה לתשובה משירה', href: '/admin/bookings?id=2008', tag: 'פגה בעוד 11 שע׳' }, { key: 'waiting:3', title: 'גנרטור שקט', sub: 'גיא מחכה לתשובה מעומר', href: '/admin/bookings?id=2016', tag: 'פגה בעוד 19 שע׳' }] },
          { key: 'unpaid', keys: ['unpaid:1', 'unpaid:2', 'unpaid:3'], label: 'אושרו ולא שולמו (יותר מיום)', count: 0, href: '/admin/bookings?f.status=approved', explain: '', items: [] },
          { key: 'ownerCancels', keys: ['ownerCancels:1', 'ownerCancels:2', 'ownerCancels:3'], label: 'ביטולים של בעלי פריטים (7 ימים)', count: 1, href: '/admin/bookings?f.status=cancelled_by_owner', explain: 'בעל הפריט ביטל אחרי שאישר. השוכר נשאר בלי הפריט, ולבעל הפריט נרשמה נקודת אמינות. כדאי לבדוק מה קרה.',
            items: [{ key: 'waiting:4', title: 'עגלת תאומים', sub: 'תמר ביטלה לנועה', href: '/admin/bookings?id=2004' }] },
          { key: 'failedMails', keys: ['failedMails:1', 'failedMails:2', 'failedMails:3'], label: 'מיילים שלא נשלחו (7 ימים)', count: 2, href: '/admin/emails?status=failed', explain: 'מיילים שהאתר ניסה לשלוח ולא הצליח, כך שהמשתמש לא קיבל את ההודעה. ליד כל אחד כתובה הסיבה.',
            items: [{ key: 'waiting:5', title: 'בקשה חדשה (לבעל הפריט)', sub: 'תמר · Gmail סירב להתחברות של חשבון השליחה. צריך לבדוק את סיסמת האפליקציה.', href: '/admin/emails?status=failed' }, { key: 'waiting:6', title: 'הודעה חדשה בצ\'אט', sub: 'איתי · כתובת המייל של הנמען לא קיימת.', href: '/admin/emails?status=failed' }] },
          { key: 'suspended', keys: [], label: 'משתמשים מושעים', count: 1, href: '/admin/users?f.status=suspended', explain: 'לא יכולים להתחבר, והמודעות שלהם מוסתרות. אפשר לבטל השעיה מכרטיס המשתמש.',
            items: [{ key: 'waiting:7', title: 'דניאל אדלר', sub: 'user9@gmail.com', href: '/admin/users?id=u9' }] },
        ],
        health: { jobAt: D(0, 0.05), jobOk: true, mailsSent24h: 64, mailsFailed24h: 1 },
        generatedAt: new Date(Date.now() - 60e3).toISOString(),
      };
      return o;
    }
    case 'search': return [
      { kind: 'user', id: 'u0', title: 'נועה כהן', sub: 'noa0 · user0@gmail.com', href: '/admin/users?id=u0' },
      { kind: 'item', id: '100', title: 'אוהל משפחתי ל-6', sub: 'מודעה #100 · נועה כהן', href: '/admin/items?q=100' },
      { kind: 'booking', id: '2003', title: 'הזמנה #2003', sub: 'רמקול JBL PartyBox · יעל ← גיא', href: '/admin/bookings?id=2003' },
    ] as SearchHit[];
    case 'users': return users;
    case 'user': {
      const u = users.find(x => x.id === args.id) ?? users[0];
      const d: UserDetail = {
        user: { ...u, marketing: true, terms_at: u.created_at, email_verified: true, banned_until: u.suspended ? '2126-01-01' : null },
        items: items.filter(i => i.owner_id === u.id), bookings: bookings.filter(b => b.owner_id === u.id || b.renter_id === u.id),
        notes: [{ id: 1, body: 'דיברתי איתה בטלפון, ביקשה עזרה בהעלאת תמונות.', created_at: D(2), author: 'עומר' }], log: log.slice(0, 1),
      };
      return d;
    }
    case 'items': return items;
    case 'bookings': return bookings;
    case 'emails': return emails;
    case 'reports': return [{ id: 1, at: D(1), status: 'open', reason: 'מודעה מטעה', details: 'התמונות לא של הפריט', reporter: 'מאיה', reporter_id: 'u1', about: 'מודעה: מקדחה', href: '/admin/items?id=1' }];
    case 'booking': {
      const b = bookings.find(x => x.id === Number(args.id)) ?? bookings[2];
      const d: BookingDetail = {
        booking: { ...b, request_message: 'היי! צריך את זה לסופ״ש בצפון, אפשר לאסוף ביום חמישי בערב?', owner_fee: Math.round(b.price * 0.075), renter_fee: Math.round(b.price * 0.075), vat: Math.round(b.deposit - b.deposit / 1.18), units: 2,
          responded_at: D(3), picked_up_at: null, completed_at: null, cancelled_at: null, terms_renter_at: D(4), terms_owner_at: D(3),
          owner_payment_sent_at: null, owner_payment_received_at: null, owner_phone: '972501234567', renter_phone: '972527654321', owner_email: 'owner@gmail.com', renter_email: 'renter@gmail.com', pickup_address: 'הרצל 12, תל אביב' },
        payments: b.paid_at ? [{ id: 1, kind: 'charge', status: 'succeeded', amount: b.deposit, provider: 'test', created_at: b.paid_at }] : [], reports: [], notes: [], log: log.slice(2, 3),
      };
      return d;
    }
    case 'bookingChat': return { messages: [{ id: 1, sender: 'מאיה (שוכר)', body: 'היי, אפשר לאסוף ב-19:00?', created_at: D(2) }, { id: 2, sender: 'איתי (בעל הפריט)', body: 'בטח, נתראה!', created_at: D(2, 9) }], media: [
      { id: 1, uploader: 'איתי (בעל הפריט)', url: 'https://picsum.photos/seed/4rent-a/600/450', type: 'image', created_at: D(1), stage: 'pickup', taken_at: D(1), lat: 32.08531, lon: 34.78177, accuracy_m: 12 },
      { id: 2, uploader: 'מאיה (שוכר)', url: 'https://picsum.photos/seed/4rent-b/600/450', type: 'image', created_at: D(0), stage: 'return', taken_at: D(0), lat: null, lon: null, accuracy_m: null },
    ] } as ChatView;
    case 'notes': case 'addNote': return [];
    case 'log': return log;
    case 'export': return { base64: '', filename: 'sample.xlsx', rows: 0, real: 0, test: 0 };
    default: return { done: true };
  }
}
