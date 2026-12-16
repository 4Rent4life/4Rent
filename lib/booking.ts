// Booking types and labels shared by the pages and the server.
import type { PriceUnit } from './data';

export type BookingStatus =
  | 'requested' | 'approved' | 'declined' | 'expired' | 'paid'
  | 'cancelled_by_renter' | 'cancelled_by_owner' | 'picked_up' | 'completed';

/** One row of my_bookings() (see migration 9). */
export type BookingRow = {
  id: number; role: 'owner' | 'renter'; status: BookingStatus;
  first_day: string; last_day: string; units: number; price_unit: PriceUnit;
  price_agorot: number; deposit_agorot: number; pay_owner_agorot: number; owner_fee_agorot: number;
  request_message: string; created_at: string; responded_at: string | null; expires_at: string | null;
  cancelled_at: string | null; paid_at: string | null; picked_up_at: string | null; completed_at: string | null;
  item_id: number; item_title: string; item_cover_path: string | null; item_city: string;
  other_id: string; other_first_name: string | null; other_avatar_path: string | null; other_read_at: string | null;
  last_message: string | null; last_message_at: string | null; last_message_mine: boolean | null; unread: number;
  i_reviewed: boolean;   // I already rated this booking
};

export type ChatMessage = { id: number; booking_id: number; sender_id: string; body: string; created_at: string; pending?: boolean; failed?: boolean };

export type Tone = 'wait' | 'ok' | 'bad' | 'done';
/** Label, colour family and icon per status, from each side's point of view. */
export function statusInfo(s: BookingStatus, role: 'owner' | 'renter'): { label: string; tone: Tone; icon: string } {
  switch (s) {
    case 'requested': return role === 'owner' ? { label: 'מחכה לתשובה שלך', tone: 'wait', icon: 'clock' } : { label: 'ממתין לאישור', tone: 'wait', icon: 'clock' };
    case 'approved': return { label: 'אושר', tone: 'ok', icon: 'check' };
    case 'paid': return { label: 'שולם', tone: 'ok', icon: 'check' };
    case 'picked_up': return role === 'renter' ? { label: 'הפריט אצלי', tone: 'ok', icon: 'key' } : { label: 'הפריט אצל השוכר', tone: 'ok', icon: 'key' };
    case 'completed': return { label: 'הסתיים', tone: 'done', icon: 'star' };
    case 'declined': return { label: 'לא אושר', tone: 'bad', icon: 'x' };
    case 'expired': return { label: 'פג תוקף', tone: 'bad', icon: 'clock' };
    case 'cancelled_by_renter': return { label: role === 'renter' ? 'ביטלת' : 'השוכר ביטל', tone: 'bad', icon: 'x' };
    case 'cancelled_by_owner': return { label: role === 'owner' ? 'ביטלת' : 'בעל הפריט ביטל', tone: 'bad', icon: 'x' };
  }
}
export const isOpen = (s: BookingStatus) => ['requested', 'approved', 'paid', 'picked_up'].includes(s);
export const chatOpen = (s: BookingStatus) => ['approved', 'paid', 'picked_up'].includes(s);
/** After a disagreement over the return documentation, the chat stays open this many days so the
 *  two sides can sort it out (Omri, 16.12); the database allows it for the same window. */
export const DISPUTE_CHAT_DAYS = 7;
/** Until when the chat stays open because of a dispute, or null (no dispute). */
export function disputeChatUntil(reports: { answer: string | null; answered_at: string | null }[]): Date | null {
  const at = reports.filter(r => r.answer === 'disputed' && r.answered_at).map(r => Date.parse(r.answered_at!)).sort((x, y) => y - x)[0];
  return at ? new Date(at + DISPUTE_CHAT_DAYS * 864e5) : null;
}
/** "23.12 בשעה 10:20" */
export const dayTime = (d: Date) => `${d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', timeZone: 'Asia/Jerusalem' })} בשעה ${d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' })}`;

// "השכרות קיימות" / "השכרות קודמות": by status and by the last rental day (Israel time)
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
type Dated = { status: BookingStatus; last_day: string };
/** Still ahead: open and the last day has not passed. */
export const isUpcoming = (r: Dated) => isOpen(r.status) && r.last_day.slice(0, 10) >= todayIso();
/** Took place: completed, or approved/paid/picked up and the dates are over. */
export const tookPlace = (r: Dated) => r.status === 'completed' || (chatOpen(r.status) && r.last_day.slice(0, 10) < todayIso());
/** Cancelled, declined, expired (or a request whose dates passed with no answer). */
export const didNotHappen = (r: Dated) => !isUpcoming(r) && !tookPlace(r);

const D = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);
const dayShort = (iso: string) => D(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });
/** "יום שני, 15.12": the weekday in words, the date in numbers (Omri, 16.12: dates as numbers everywhere) */
export const dayLong = (iso: string) => D(iso).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' });
/** "12.12–14.12" or a single day */
/** Numeric dates read left to right (start on the left) even inside Hebrew text: the range is an LTR isolate. */
export const ltr = (s: string) => `\u2066${s}\u2069`;
export const rangeShort = (a: string, b: string) => (a === b ? dayShort(a) : ltr(`${dayShort(a)}–${dayShort(b)}`));
export const rangeLong = (a: string, b: string) => (a === b ? dayLong(a) : `${dayLong(a)} – ${dayLong(b)}`);
/** "05/12" and "05/12–11/12": numbers only, always two digits (the chats list) */
const dayNum = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const rangeNum = (a: string, b: string) => (a === b ? dayNum(a) : ltr(`${dayNum(a)}–${dayNum(b)}`));
/** How many rental days (both ends included). */
export const daysIn = (a: string, b: string) => Math.round((D(b).getTime() - D(a).getTime()) / 864e5) + 1;
/** "להזמין שוב": the item page picks the nearest free dates of the same length and opens the request. */
export const againHref = (r: { item_id: number; first_day: string; last_day: string }) => `/item/${r.item_id}?again=${daysIn(r.first_day, r.last_day)}`;
export const daysText = (n: number) => (n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`);
export const shekels =(agorot: number) => `₪${(agorot / 100).toLocaleString('he-IL', { minimumFractionDigits: agorot % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** "עוד 5 שעות" / "עוד 40 דקות" until a deadline, or null when passed. */
export function timeLeft(iso: string | null, now = Date.now()): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return null;
  const h = Math.floor(ms / 36e5), m = Math.ceil((ms % 36e5) / 6e4);
  return h >= 1 ? `עוד ${h} ${h === 1 ? 'שעה' : 'שעות'}` : `עוד ${m} דקות`;
}

/** Chat clock "14:05", or a day label for older messages in lists. */
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
export function whenShort(iso: string, now = new Date()) {
  const d = new Date(iso);
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  if (days === 0) return clock(iso);
  if (days === 1) return 'אתמול';
  if (days < 7) return d.toLocaleDateString('he-IL', { weekday: 'long' });
  return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });
}
export function dayLabel(iso: string, now = new Date()) {
  const d = new Date(iso);
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  if (days === 0) return 'היום';
  if (days === 1) return 'אתמול';
  return d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' });
}

/** A date as YYYY-MM-DD in local time (how the database writes dates). */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
