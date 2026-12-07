// The renter pays the operating fees (both sides' 7.5%) after the owner approved.
// TEST MODE ONLY for now: no payment provider is connected, so on local dev and
// deploy previews this records a pretend payment (payments.provider = 'test') and
// moves the booking to paid as the system. The live site answers "not yet".
// A real provider will replace this with: create a payment page → webhook → paid.
import { mailTransition, originOf, paymentsMode } from '@/lib/booking-server';
import { admin } from '@/lib/server';

// The live site's address (SITE_URL). The test payment is refused there even if a build carried
// the 'test' mode by mistake: the check is made on every request, not at build time.
const liveHost = () => { try { return new URL(process.env.SITE_URL ?? '').host; } catch { return ''; } };

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const host = req.headers.get('x-forwarded-host') ?? new URL(req.url).host;
  if (paymentsMode() !== 'test' || (liveHost() && host === liveHost())) return Response.json({ error: 'התשלום באתר ייפתח בקרוב.' }, { status: 503 });
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, ''), a = admin();
  if (!token || !a) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: 'בקשה לא תקינה' }, { status: 400 });

  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'צריך להתחבר קודם' }, { status: 401 });
  const { data: b } = await a.from('bookings').select('id, renter_id, status, deposit_agorot').eq('id', id).maybeSingle();
  if (!b || b.renter_id !== user.id) return Response.json({ error: 'אין הרשאה להזמנה הזו' }, { status: 403 });
  if (b.status === 'paid') return Response.json({ ok: true, status: 'paid' });
  if (b.status !== 'approved') return Response.json({ error: 'אפשר לשלם רק אחרי שבעל הפריט אישר' }, { status: 400 });

  const ref = `test-${id}-${Date.now()}`;
  const { error: payErr } = await a.from('payments').insert({
    booking_id: id, kind: 'charge', status: 'succeeded', amount_agorot: b.deposit_agorot, provider: 'test', provider_ref: ref,
    raw: { note: 'test mode: no money moved' },
  });
  if (payErr) return Response.json({ error: 'התשלום לא נרשם בגלל תקלה אצלנו. נסו שוב בעוד רגע, ואם זה חוזר כתבו לנו.' }, { status: 500 });
  const { error } = await a.rpc('booking_transition', { p_booking_id: id, p_to: 'paid' });   // as the system
  if (error) return Response.json({ error: error.message || 'התשלום לא נרשם בגלל תקלה אצלנו. נסו שוב בעוד רגע, ואם זה חוזר כתבו לנו.' }, { status: 400 });
  try { await mailTransition(id, 'paid', originOf(req)); } catch (e) { console.error('mailTransition paid', e); }
  return Response.json({ ok: true, status: 'paid', test: true });
}
