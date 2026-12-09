// Send a chat message, as the signed-in side. The database checks the chat is
// open and hides phones/emails before payment; the other side sees it live
// (Supabase Realtime) and may get a calm email (see mailNewMessage).
import { after } from 'next/server';
import { asUser, mailNewMessage, originOf } from '@/lib/booking-server';
import { clientIp, limited } from '@/lib/server';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = asUser(req);
  if (!c) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });
  const id = Number((await params).id);
  const { body } = await req.json().catch(() => ({})) as { body?: string };
  const text = (body ?? '').trim();
  if (!Number.isInteger(id) || !text) return Response.json({ error: 'ההודעה ריקה' }, { status: 400 });
  if (text.length > 2000) return Response.json({ error: 'ההודעה ארוכה מדי (עד 2,000 תווים)' }, { status: 400 });
  if (await limited(`msg:${clientIp(req)}`, 60, 10 * 60e3)) return Response.json({ error: 'שלחתם הרבה הודעות ברצף. חכו רגע ונסו שוב.' }, { status: 429 });

  const { data: { user } } = await c.auth.getUser();
  if (!user) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });
  const { data, error } = await c.from('booking_messages').insert({ booking_id: id, sender_id: user.id, body: text })
    .select('id, booking_id, sender_id, body, created_at').single();
  if (error || !data) return Response.json({ error: error?.message || 'ההודעה לא נשלחה, כנראה בגלל חיבור לא יציב. בדקו את החיבור ושלחו שוב.' }, { status: 400 });
  // the email must not hold up the chat: sent after the reply, errors only logged
  after(() => mailNewMessage(id, user.id, data.body, originOf(req)).catch(e => console.error('mailNewMessage', e)));
  return Response.json(data);
}
