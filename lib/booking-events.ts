// Which booking changes deserve a big popup (components/booking/EventPopup.tsx): what the
// other side did (approved, reserved, cancelled...), a new request, the handover and the end
// of the rental. Pure: the popup compares each booking's status with the last one this
// browser saw.
import { rangeLong, type BookingRow } from './booking';

export type BookingEvent = {
  id: string; tone: 'good' | 'calm' | 'party'; icon: string;
  title: string; text: string; cta: { label: string; href: string };
};

/** The popup for one booking that just reached its current status, or null. */
export function eventFor(b: BookingRow): BookingEvent | null {
  const other = b.other_first_name || (b.role === 'owner' ? 'השוכר' : 'בעל הפריט');
  const page = `/bookings/${b.id}`;
  const key = `${b.id}:${b.status}`;
  const renter = b.role === 'renter';
  switch (b.status) {
    case 'requested': return renter ? null : { id: key, tone: 'good', icon: 'inbox', title: `בקשה חדשה מ${other}`,
      text: `${other} רוצה לשכור את ${b.item_title} ב${rangeLong(b.first_day, b.last_day)}. יש 24 שעות לענות.`, cta: { label: 'לבקשה', href: page } };
    case 'approved': return !renter ? null : { id: key, tone: 'party', icon: 'check', title: `${other} אישר/ה! הפריט פנוי בשבילך`,
      text: `${b.item_title} מחכה לך ב${rangeLong(b.first_day, b.last_day)}. עכשיו משריינים את הפריט, והצ'אט ביניכם כבר פתוח.`, cta: { label: 'לשריון הפריט', href: page } };
    case 'declined': return !renter ? null : { id: key, tone: 'calm', icon: 'cal', title: 'הפריט לא פנוי בתאריכים האלה',
      text: `${other} לא יכול/ה הפעם, ולא חויבת בכלום. אולי פריט דומה באזור פנוי בתאריכים שלך?`, cta: { label: 'לחיפוש פריט אחר', href: '/#items' } };
    case 'paid': return renter ? null : { id: key, tone: 'party', icon: 'lock', title: `${other} שריין/ה את ${b.item_title}`,
      text: 'הפריט שוריין. פרטי הקשר שלכם גלויים עכשיו זה לזה, ואפשר לתאם את האיסוף בצ\'אט.', cta: { label: 'להזמנה', href: page } };
    case 'cancelled_by_owner': return !renter ? null : { id: key, tone: 'calm', icon: 'x', title: `${other} ביטל/ה את ההזמנה`,
      text: `${b.item_title} כבר לא זמין בתאריכים שלך. אם שריינת, דמי השריון חוזרים אליך במלואם.`, cta: { label: 'לחיפוש פריט אחר', href: '/#items' } };
    case 'cancelled_by_renter': return renter ? null : { id: key, tone: 'calm', icon: 'x', title: `${other} ביטל/ה את ההזמנה`,
      text: `התאריכים של ${b.item_title} פנויים שוב להשכרה.`, cta: { label: 'להזמנה', href: page } };
    case 'picked_up': return { id: key, tone: 'good', icon: 'checks', title: 'המסירה נרשמה',
      text: `שניכם אישרתם את מצב ${b.item_title}. ${renter ? 'השכרה נעימה! כשמחזירים, מתעדים גם את ההחזרה מעמוד ההזמנה.' : 'כשהפריט חוזר, מתעדים גם את ההחזרה מעמוד ההזמנה.'}`, cta: { label: 'להזמנה', href: page } };
    case 'completed': return b.i_reviewed ? null : { id: key, tone: 'party', icon: 'star', title: 'ההשכרה הסתיימה!',
      text: `איך היה עם ${other}? הדירוג שלך הוא מה שבונה אמון ב-4Rent, לשניכם ולכל מי שיבוא אחריכם. זה לוקח 10 שניות.`,
      cta: { label: `לדרג את ${other}`, href: `${page}#review-${b.id}` } };
    default: return null;
  }
}

/**
 * Compares my bookings with the statuses this browser saw last time. Returns the popups to
 * show and the statuses to remember. The first time (nothing remembered) only remembers.
 * A booking seen for the first time pops only when it is a new request to me.
 */
export function newEvents(rows: BookingRow[], seen: Record<string, string> | null) {
  const next: Record<string, string> = {};
  const events: BookingEvent[] = [];
  for (const b of rows) {
    next[b.id] = b.status;
    if (!seen || seen[b.id] === b.status) continue;
    if (seen[b.id] === undefined && !(b.role === 'owner' && b.status === 'requested')) continue;
    const e = eventFor(b);
    if (e) events.push(e);
  }
  return { events, next };
}
