// Personal area: change the password while signed in. The current password is
// checked first (a fresh sign-in on a throwaway client), then the new one is set
// and the "password changed" security email goes out.
import { after } from 'next/server';
import { passwordChanged } from '@/lib/email-templates';
import { mailUser } from '@/lib/mail';
import { admin, anon, clientIp, limited } from '@/lib/server';

const PASS_RE = /^(?=.*[A-Za-zא-ת])(?=.*\d).{8,}$/;

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin(), c = anon();
  if (!a || !c || !token) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user?.email) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  if (limited(`pwd:ip:${clientIp(req)}`, 20, 15 * 60e3) || limited(`pwd:user:${user.id}`, 6, 15 * 60e3))
    return Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה.' }, { status: 429 });

  const { current, next } = await req.json().catch(() => ({})) as { current?: string; next?: string };
  if (typeof current !== 'string' || typeof next !== 'string') return Response.json({ error: 'משהו השתבש. נסו שוב.' }, { status: 400 });
  if (!PASS_RE.test(next)) return Response.json({ error: 'הסיסמה החדשה צריכה לפחות 8 תווים, עם אות אחת וספרה אחת', field: 'next' }, { status: 400 });
  if (next === current) return Response.json({ error: 'הסיסמה החדשה זהה לנוכחית', field: 'next' }, { status: 400 });

  const check = await c.auth.signInWithPassword({ email: user.email, password: current });
  if (check.error) return Response.json({ error: 'הסיסמה הנוכחית לא נכונה', field: 'current' }, { status: 400 });
  await c.auth.signOut({ scope: 'local' }).catch(() => {});   // drop the check session, keep the user's own

  const { error } = await a.auth.admin.updateUserById(user.id, { password: next });
  if (error) return Response.json({ error: 'לא הצלחנו לשמור את הסיסמה. בחרו סיסמה אחרת.', field: 'next' }, { status: 400 });

  const base = new URL(req.url).origin, when = new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'long', timeStyle: 'short' });
  after(() => mailUser(user.id, 'account', `pwd:${user.id}:${Date.now()}`, first => passwordChanged(first, base, when), { mandatory: true })
    .catch(e => console.error('password mail', e)));
  return Response.json({ ok: true });
}
