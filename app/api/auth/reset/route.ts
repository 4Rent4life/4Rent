// Forgot password, step 1: email a reset code to the account behind a username.
// Always answers the same, so it can't be used to find out which usernames exist.
import { anon, clientIp, emailForUsername, limited } from '@/lib/server';

export async function POST(req: Request) {
  const { username } = await req.json().catch(() => ({})) as { username?: string };
  const name = typeof username === 'string' ? username.trim().toLowerCase().slice(0, 40) : '';
  if (name && !limited(`reset:ip:${clientIp(req)}`, 10, 60 * 60e3) && !limited(`reset:user:${name}`, 3, 60 * 60e3)) {
    try {
      const email = await emailForUsername(name);
      if (email) await anon()?.auth.resetPasswordForEmail(email);
    } catch (e) { console.error('reset:', e); }
  }
  return Response.json({ ok: true });
}
