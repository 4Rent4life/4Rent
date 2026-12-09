// Approve / decline / cancel, as the signed-in side. booking_transition() decides who may do
// what; we email the other side. Approving needs the rental terms accepted (the site shows them).
// The handover and the return move the booking on by themselves (submit_handover / answer_handover).
import { alertStaffOwnerCancel } from '@/lib/admin-server';
import { asUser, mailAutoDeclined, mailTransition, originOf } from '@/lib/booking-server';

const ALLOWED = ['approved', 'declined', 'cancelled_by_renter', 'cancelled_by_owner'];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = asUser(req);
  if (!c) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });
  const id = Number((await params).id);
  const { to, terms } = await req.json().catch(() => ({})) as { to?: string; terms?: boolean };
  if (!Number.isInteger(id) || !to || !ALLOWED.includes(to)) return Response.json({ error: 'בקשה לא תקינה' }, { status: 400 });
  if (to === 'approved' && terms !== true) return Response.json({ error: 'כדי לאשר צריך להסכים לתנאי ההשכרה' }, { status: 400 });

  const { data, error } = await c.rpc('booking_transition', { p_booking_id: id, p_to: to });
  if (error || !data) return Response.json({ error: error?.message || 'העדכון לא נשמר, כנראה בגלל חיבור לא יציב. רעננו את העמוד ונסו שוב.' }, { status: 400 });
  try { await mailTransition(id, to, originOf(req)); } catch (e) { console.error('mailTransition', e); }
  if (to === 'approved') { try { await mailAutoDeclined(id, originOf(req)); } catch (e) { console.error('mailAutoDeclined', e); } }
  if (to === 'cancelled_by_owner') { try { await alertStaffOwnerCancel(id, originOf(req)); } catch (e) { console.error('alertStaffOwnerCancel', e); } }
  return Response.json({ ok: true, status: (data as { status: string }).status });
}
