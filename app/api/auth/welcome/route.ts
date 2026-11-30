// Welcome email, once per account, right after the email code is confirmed.
// The sign-up form calls this with the new session; it only sends for an
// account created in the last day, and the dedupe key keeps it to one email.
import { welcome } from '@/lib/email-templates';
import { mailUser } from '@/lib/mail';
import { admin } from '@/lib/server';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin();
  if (!a || !token) return Response.json({ ok: false }, { status: 400 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user?.email_confirmed_at || Date.now() - Date.parse(user.created_at) > 864e5) return Response.json({ ok: false });
  const base = new URL(req.url).origin;
  const sent = await mailUser(user.id, 'account', `welcome:${user.id}`, first => welcome(first, base), { mandatory: true });
  return Response.json({ ok: sent });
}
