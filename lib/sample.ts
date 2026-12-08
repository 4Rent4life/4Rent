'use client';
// Local development only: ?me=sample on any page signs in a made-up account with
// made-up bookings and chat (nothing is read from or written to the database), so
// signed-in screens can be checked without a real account. ?me=off ends it.
import type { Account } from './account';
import type { BookingRow, ChatMessage } from './booking';

/** '1' = the sample account, 'google' = a new Google account that has not finished sign-up (?me=google) */
export const sampleMe = (): string | false => {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return false;
  const q = new URLSearchParams(location.search).get('me');
  if (q === 'sample' || q === 'google') sessionStorage.setItem('4rent:sampleMe', q === 'google' ? 'google' : '1');
  if (q === 'off') sessionStorage.removeItem('4rent:sampleMe');
  return sessionStorage.getItem('4rent:sampleMe') ?? false;
};

export const SAMPLE_USER: Account = { id: 'sample-me', username: 'sample', first: 'דנה', last: 'כהן', phone: '0501234567', email: 'sample@4rent.test', admin: false, avatar: '/logo.jpeg' };

const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const base = {
  units: 2, price_unit: 'day' as const, price_agorot: 120000, deposit_agorot: 18000, pay_owner_agorot: 111000, owner_fee_agorot: 9000,
  request_message: 'היי, אשמח לשכור לסופ״ש', expires_at: null, cancelled_at: null, picked_up_at: null, completed_at: null,
  item_cover_path: null, other_avatar_path: null, other_read_at: ago(1), last_message_mine: false, i_reviewed: false,
};
export const SAMPLE_BOOKINGS: BookingRow[] = [
  { ...base, id: 9001, role: 'renter', status: 'approved', first_day: day(3), last_day: day(4), created_at: ago(30), responded_at: ago(26), paid_at: null,
    item_id: 1, item_title: 'מצלמת Sony A7 III עם עדשה', item_city: 'תל אביב', other_id: 'o1', other_first_name: 'עומר',
    last_message: 'בטח, אפשר לאסוף ביום חמישי בערב', last_message_at: ago(2), unread: 2 },
  { ...base, id: 9002, role: 'owner', status: 'requested', first_day: day(6), last_day: day(7), created_at: ago(3), responded_at: null, paid_at: null,
    item_id: 2, item_title: 'אוהל ל-4 אנשים', item_city: 'חיפה', other_id: 'o2', other_first_name: 'נועה',
    last_message: null, last_message_at: null, unread: 0 },
  { ...base, id: 9006, role: 'owner', status: 'requested', first_day: day(7), last_day: day(8), created_at: ago(2), responded_at: null, paid_at: null,
    item_id: 2, item_title: 'אוהל ל-4 אנשים', item_city: 'חיפה', other_id: 'o6', other_first_name: 'איתי',
    last_message: null, last_message_at: null, unread: 0 },
  { ...base, id: 9003, role: 'owner', status: 'paid', first_day: day(0), last_day: day(2), created_at: ago(72), responded_at: ago(70), paid_at: ago(60),
    item_id: 3, item_title: 'עובד של שיין', item_city: 'תל אביב', other_id: 'o3', other_first_name: 'עומר',
    last_message: 'מגיע בשש', last_message_at: ago(3), unread: 0 },
  { ...base, id: 9004, role: 'owner', status: 'picked_up', first_day: day(-1), last_day: day(1), created_at: ago(100), responded_at: ago(98), paid_at: ago(90), picked_up_at: ago(20),
    item_id: 4, item_title: 'עובד של שיין', item_city: 'תל אביב', other_id: 'o3', other_first_name: 'עומר',
    last_message: 'תודה!', last_message_at: ago(19), unread: 0 },
];
const SAMPLE_DONE: BookingRow = { ...base, id: 9005, role: 'renter', status: 'completed', first_day: day(-6), last_day: day(-4), created_at: ago(200), responded_at: ago(198), paid_at: ago(190), picked_up_at: ago(150), completed_at: ago(90),
  item_id: 1, item_title: 'אוהל משפחתי ל-6 אנשים', item_city: 'פתח תקווה', other_id: 'o5', other_first_name: 'אורי', last_message: 'תודה רבה!', last_message_at: ago(91), unread: 0 };
SAMPLE_BOOKINGS.push(SAMPLE_DONE);
export const SAMPLE_ITEMS = [{ id: 82, title: 'בושם', status: 'active' as const, price_agorot: 99500, price_unit: 'day', views: 26, created_at: ago(300), city: 'בחן', cover: null, week_price_agorot: 450000, deposit_agorot: 50000, description: '' }];
export const SAMPLE_DEMAND = [
  { words: 'מקדחה', category_id: 'tools', searches: 9, unanswered: 4, area: 'מודיעין' },
  { words: 'מקדחות', category_id: 'tools', searches: 3, unanswered: 1, area: 'מודיעין' },
  { words: 'אוהל', category_id: 'camping', searches: 6, unanswered: 0, area: 'מודיעין' },
  { words: 'רחפן', category_id: 'photo', searches: 4, unanswered: 4, area: 'מודיעין' },
  { words: 'בושם', category_id: null, searches: 2, unanswered: 0, area: 'מודיעין' },
];
export const SAMPLE_ITEM_STATS = [{ item_id: 82, rentals: 3, earned_agorot: 279000, upcoming_agorot: 93000, views: 26, views_week: 9, favorites: 4, requests_30d: 2 }];
export const SAMPLE_SUMMARY = { rentals: 3, ratingAvg: 4.9, ratingCount: 2, responseMin: 35, answered: 4, repeatRenters: 1, earned: 2790 };
export const SAMPLE_RENTER = { rentals: 3, ratingAvg: 4.9, ratingCount: 2 };
export const SAMPLE_CONTACT = { first_name: 'עומר', last_name: 'ארנסון', phone: '972542341426', pickup_address: 'הרצל 12, תל אביב', pickup_notes: 'קומה 2' };
export const sampleMessages = (id: number): ChatMessage[] => id < 9001 || id === 9002 ? [] : [
  { id: 1, booking_id: id, sender_id: 'sample-me', body: 'היי עומר, המצלמה פנויה בתאריכים האלה?', created_at: ago(29) },
  { id: 2, booking_id: id, sender_id: 'o1', body: 'היי! כן, פנויה. אישרתי את הבקשה', created_at: ago(26) },
  { id: 3, booking_id: id, sender_id: 'sample-me', body: 'מעולה, תודה! מתי נוח לך שאאסוף?', created_at: ago(5) },
  { id: 4, booking_id: id, sender_id: 'o1', body: 'בטח, אפשר לאסוף ביום חמישי בערב', created_at: ago(2) },
  { id: 5, booking_id: id, sender_id: 'o1', body: 'יש גם סוללה נוספת ושני כרטיסי זיכרון', created_at: ago(2) },
  ...Array.from({ length: 10 }, (_, i) => ({ id: 10 + i, booking_id: id, sender_id: i % 2 ? 'o1' : 'sample-me', body: `הודעה לבדיקת גלילה מספר ${i + 1}`, created_at: ago(1.5 - i * 0.1) })),
];
