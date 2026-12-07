// New booking request, as the signed-in renter. The database checks everything
// (create_booking: dates, availability, not your own item, verified account) and
// writes the owner's in-site notification; here we add the email to the owner. The renter must
// accept the rental terms (the request dialog shows them; the database stamps the time).
import { asUser, mailNewRequest, originOf } from '@/lib/booking-server';
import { clientIp, limited } from '@/lib/server';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(req: Request) {
  const c = asUser(req);
  if (!c) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });
  const { itemId, start, end, message, terms } = await req.json().catch(() => ({})) as { itemId?: number; start?: string; end?: string; message?: string; terms?: boolean };
  if (!Number.isInteger(itemId) || !start || !end || !DAY.test(start) || !DAY.test(end))
    return Response.json({ error: 'בחרו תאריכים' }, { status: 400 });
  if (terms !== true) return Response.json({ error: 'כדי לשלוח בקשה צריך להסכים לתנאי ההשכרה' }, { status: 400 });
  if (await limited(`book:${clientIp(req)}`, 15, 60 * 60e3)) return Response.json({ error: 'שלחתם הרבה בקשות. נסו שוב בעוד שעה.' }, { status: 429 });

  const { data, error } = await c.rpc('create_booking', {
    p_item_id: itemId, p_start: start, p_end: end, p_message: (message ?? '').slice(0, 1000),
  });
  if (error || !data) return Response.json({ error: error?.message || 'הבקשה לא נשלחה, כנראה בגלל חיבור לא יציב. בדקו את החיבור ושלחו שוב.' }, { status: 400 });
  const id = (data as { id: number }).id;
  try { await mailNewRequest(id, originOf(req)); } catch (e) { console.error('mailNewRequest', e); }
  return Response.json({ id });
}
