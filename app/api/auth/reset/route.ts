// Forgot password, step 1: email a reset code to the address.
// Always answers the same, so it can't be used to find out who has an account.
// Limits: Supabase allows one email a minute per account; we allow 6 an hour per
// address and 20 per IP. Reasons for not sending go to the server log only.
import { anon, clientIp, limited } from '@/lib/server';
import { turnstileOk } from '@/lib/turnstile';

export async function POST(req: Request) {
  const { email, token } = await req.json().catch(() => ({})) as { email?: string; token?: string };
  const address = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : '';
  if (!address.includes('@')) return Response.json({ ok: true });
  if (!(await turnstileOk(token, clientIp(req)))) { console.warn('reset: turnstile refused'); return Response.json({ ok: true }); }
  if (await limited(`reset:ip:${clientIp(req)}`, 20, 60 * 60e3) || await limited(`reset:user:${address}`, 6, 60 * 60e3)) {
    console.warn('reset: rate limited');
    return Response.json({ ok: true });
  }
  try {
    const res = await anon()?.auth.resetPasswordForEmail(address);
    if (res?.error) console.warn('reset: supabase refused:', res.error.code ?? '', res.error.status ?? '', res.error.message);
  } catch (e) { console.error('reset:', e); }
  return Response.json({ ok: true });
}
