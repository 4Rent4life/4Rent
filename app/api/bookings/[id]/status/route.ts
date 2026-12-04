// Approve / decline / cancel / picked up / completed, as the signed-in side.
// booking_transition() decides who may do what; we email the other side.
import { alertStaffOwnerCancel } from '@/lib/admin-server';
import { asUser, mailTransition, originOf } from '@/lib/booking-server';

const ALLOWED = ['approved', 'declined', 'cancelled_by_renter', 'cancelled_by_owner', 'picked_up', 'completed'];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = asUser(req);
  if (!c) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });
  const id = Number((await params).id);
  const { to } = await req.json().catch(() => ({})) as { to?: string };
  if (!Number.isInteger(id) || !to || !ALLOWED.includes(to)) return Response.json({ error: 'בקשה לא תקינה' }, { status: 400 });

  const { data, error } = await c.rpc('booking_transition', { p_booking_id: id, p_to: to });
  if (error || !data) return Response.json({ error: error?.message || 'לא הצלחנו לעדכן. נסו שוב.' }, { status: 400 });
  try { await mailTransition(id, to, originOf(req)); } catch (e) { console.error('mailTransition', e); }
  if (to === 'cancelled_by_owner') { try { await alertStaffOwnerCancel(id, originOf(req)); } catch (e) { console.error('alertStaffOwnerCancel', e); } }
  return Response.json({ ok: true, status: (data as { status: string }).status });
}
