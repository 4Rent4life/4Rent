// Forgot password, step 1: email a reset code to the account behind a username.
// Always answers the same, so it can't be used to find out which usernames exist.
// Limits: Supabase allows one email a minute per account; we allow 6 an hour per
// username and 20 per IP. Reasons for not sending go to the server log only.
import { anon, clientIp, emailForUsername, limited } from '@/lib/server';
import { turnstileOk } from '@/lib/turnstile';

export async function POST(req: Request) {
  const { username, token } = await req.json().catch(() => ({})) as { username?: string; token?: string };
  const name = typeof username === 'string' ? username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 20) : '';
  if (!name) return Response.json({ ok: true });
  if (!(await turnstileOk(token, clientIp(req)))) { console.warn('reset: turnstile refused'); return Response.json({ ok: true }); }
  if (await limited(`reset:ip:${clientIp(req)}`, 20, 60 * 60e3) || await limited(`reset:user:${name}`, 6, 60 * 60e3)) {
    console.warn('reset: rate limited');
    return Response.json({ ok: true });
  }
  try {
    const email = await emailForUsername(name);
    if (!email) { console.warn('reset: no verified account for this username'); return Response.json({ ok: true }); }
    const res = await anon()?.auth.resetPasswordForEmail(email);
    if (res?.error) console.warn('reset: supabase refused:', res.error.code ?? '', res.error.status ?? '', res.error.message);
  } catch (e) { console.error('reset:', e); }
  return Response.json({ ok: true });
}
