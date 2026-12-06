// Forgot password, step 2: check the emailed code, set the new password, sign in.
import { after } from 'next/server';
import { passwordChanged } from '@/lib/email-templates';
import { mailUser } from '@/lib/mail';
import { anon, clientIp, emailForUsername, limited } from '@/lib/server';

const PASS_RE = /^(?=.*[A-Za-zא-ת])(?=.*\d).{8,}$/;
const BAD = 'הקוד לא נכון או שפג תוקפו';

export async function POST(req: Request) {
  const { username, code, password } = await req.json().catch(() => ({})) as { username?: string; code?: string; password?: string };
  if (typeof username !== 'string' || typeof code !== 'string' || typeof password !== 'string')
    return Response.json({ error: BAD }, { status: 400 });
  if (!PASS_RE.test(password)) return Response.json({ error: 'הסיסמה צריכה לפחות 8 תווים, עם אות אחת וספרה אחת' }, { status: 400 });
  const name = username.trim().toLowerCase().slice(0, 40);
  if (await limited(`confirm:ip:${clientIp(req)}`, 20, 15 * 60e3) || await limited(`confirm:user:${name}`, 6, 15 * 60e3))
    return Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה.' }, { status: 429 });

  try {
    const email = await emailForUsername(name);
    const c = anon();
    if (!email || !c) return Response.json({ error: BAD }, { status: 400 });
    const { data, error } = await c.auth.verifyOtp({ email, token: code.trim(), type: 'recovery' });
    if (error || !data.session) return Response.json({ error: BAD }, { status: 400 });
    const upd = await c.auth.updateUser({ password });
    if (upd.error) return Response.json({ error: 'לא הצלחנו לשמור את הסיסמה. בחרו סיסמה אחרת.' }, { status: 400 });
    const { data: s } = await c.auth.getSession();
    const session = s.session ?? data.session;
    // security notice: always sent, the user cannot turn it off
    const uid = session.user.id, base = new URL(req.url).origin, when = new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'long', timeStyle: 'short' });
    after(() => mailUser(uid, 'account', `pwd:${uid}:${Date.now()}`, first => passwordChanged(first, base, when), { mandatory: true })
      .catch(e => console.error('password mail', e)));
    return Response.json({ access_token: session.access_token, refresh_token: session.refresh_token });
  } catch (e) {
    console.error('reset confirm:', e);
    return Response.json({ error: 'האיפוס לא זמין כרגע. נסו שוב בעוד כמה דקות.' }, { status: 503 });
  }
}
