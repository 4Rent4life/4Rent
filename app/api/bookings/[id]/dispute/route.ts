// Tell the staff about a dispute: called by the page right after one side answered the other
// side's return documentation with "I don't agree". The answer itself is saved by the database
// (answer_handover); this route only checks that the caller is one of the two sides and that a
// fresh dispute is really there, then emails ADMIN_EMAIL once per booking.
import { asUser } from '@/lib/booking-server';
import { admin, clientIp, limited } from '@/lib/server';
import { mailStaff, siteUrl } from '@/lib/mail';
import { staffDispute } from '@/lib/email-templates';
import { bookingHref } from '@/lib/admin-types';
import { dayTime, disputeChatUntil } from '@/lib/booking';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = asUser(req), a = admin();
  if (!c) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });
  if (!a) return Response.json({ error: 'השירות לא זמין כרגע' }, { status: 503 });
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: 'הזמנה לא תקינה' }, { status: 400 });
  if (await limited(`dispute:${clientIp(req)}`, 10, 10 * 60e3)) return Response.json({ error: 'נסו שוב בעוד כמה דקות' }, { status: 429 });
  const { data: { user } } = await c.auth.getUser();
  if (!user) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });

  const { data: b } = await a.from('bookings').select('id, owner_id, renter_id, during, items(title)').eq('id', id).maybeSingle();
  if (!b || ![b.owner_id, b.renter_id].includes(user.id)) return Response.json({ error: 'אין הרשאה' }, { status: 403 });
  const { data: reps } = await a.from('handover_reports').select('side, user_id, note, outcome, answer, answer_note, answered_at').eq('booking_id', id).eq('stage', 'return');
  // the dispute is on the other side's report, answered by me, within the last hour
  const r = (reps ?? []).find(x => x.answer === 'disputed' && x.user_id !== user.id && x.answered_at && Date.now() - Date.parse(x.answered_at) < 36e5);
  if (!r) return Response.json({ error: 'לא נמצאה מחלוקת' }, { status: 404 });

  const key = `dispute:${id}`;
  const { count } = await a.from('notification_log').select('id', { count: 'exact', head: true }).like('dedupe_key', `${key}:%`).eq('status', 'sent');
  if (count) return Response.json({ ok: true, already: true });

  const { data: ppl } = await a.from('profiles').select('id, first_name').in('id', [b.owner_id, b.renter_id]);
  const nm = (uid: string) => ppl?.find(p => p.id === uid)?.first_name || (uid === b.owner_id ? 'בעל הפריט' : 'השוכר');
  // the booking keeps its days as a range [first day, day after the last day)
  const [first, after] = String(b.during).slice(1, -1).split(',');
  const last = new Date(Date.parse(`${after}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const until = disputeChatUntil(reps ?? []);
  const base = siteUrl();
  const m = staffDispute({
    id, item: (b.items as { title?: string } | null)?.title ?? '', first, last,
    who: nm(user.id), whoRole: user.id === b.owner_id ? 'owner' : 'renter', other: nm(r.user_id),
    reason: r.answer_note ?? '', outcome: r.outcome, note: r.note, chatUntil: until ? dayTime(until) : '',
  }, `${base}${bookingHref(id)}`);
  const ok = await mailStaff(m.subject, m.html, m.text, { title: m.title, cta: m.cta, dedupe: key });
  return Response.json({ ok });
}
