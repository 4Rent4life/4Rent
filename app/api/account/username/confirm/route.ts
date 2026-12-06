// Personal area, change the username, step 2: check the emailed code, save the new username
// (profile_private + the sign-in display name) and send the account a security notice.
import { after } from 'next/server';
import { usernameChanged } from '@/lib/email-templates';
import { mailUser } from '@/lib/mail';
import { admin, clientIp, limited } from '@/lib/server';
import { codeIsRight } from '@/lib/username-code';

const USER_RE = /^[a-z0-9_.]{3,20}$/;
const BAD = 'הקוד לא נכון או שפג תוקפו';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin(), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!a || !token || !key) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  if (await limited(`unamec:ip:${clientIp(req)}`, 20, 15 * 60e3) || await limited(`unamec:user:${user.id}`, 6, 15 * 60e3))
    return Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה.' }, { status: 429 });

  const { username, code } = await req.json().catch(() => ({})) as { username?: string; code?: string };
  const name = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (!USER_RE.test(name) || typeof code !== 'string' || !codeIsRight(key, user.id, name, code))
    return Response.json({ error: BAD }, { status: 400 });

  const { data: me } = await a.from('profile_private').select('username').eq('user_id', user.id).maybeSingle();
  const { error } = await a.from('profile_private').update({ username: name }).eq('user_id', user.id);
  if (error) {
    const taken = error.code === '23505';      // someone took it between the two steps
    return Response.json({ error: taken ? 'שם המשתמש הזה נתפס בינתיים, בחרו אחר' : 'לא הצלחנו לשמור. נסו שוב.' }, { status: taken ? 409 : 500 });
  }
  await a.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, username: name, display_name: name } }).catch(() => {});
  const old = me?.username ?? '', base = new URL(req.url).origin;
  const when = new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'long', timeStyle: 'short' });
  // security notice: always sent, the user cannot turn it off
  after(() => mailUser(user.id, 'account', `uname-done:${user.id}:${Date.now()}`, first => usernameChanged(first, old, name, base, when), { mandatory: true })
    .catch(e => console.error('username mail', e)));
  return Response.json({ ok: true, username: name });
}
