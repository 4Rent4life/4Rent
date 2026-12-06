// Personal area, change the username, step 1: check the new name and email a 6-digit code to
// the account's email (the code is computed, not stored: lib/username-code.ts).
import { usernameCode } from '@/lib/email-templates';
import { mailUser } from '@/lib/mail';
import { admin, clientIp, limited } from '@/lib/server';
import { makeCode } from '@/lib/username-code';

const USER_RE = /^[a-z0-9_.]{3,20}$/;

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin(), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!a || !token || !key) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  if (await limited(`uname:ip:${clientIp(req)}`, 20, 60 * 60e3) || await limited(`uname:user:${user.id}`, 6, 60 * 60e3))
    return Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.' }, { status: 429 });

  const { username } = await req.json().catch(() => ({})) as { username?: string };
  const name = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (!USER_RE.test(name)) return Response.json({ error: 'שם משתמש: 3–20 תווים, אותיות באנגלית, ספרות, נקודה או קו תחתון' }, { status: 400 });
  const { data: me } = await a.from('profile_private').select('username').eq('user_id', user.id).maybeSingle();
  if (me?.username === name) return Response.json({ error: 'זה כבר שם המשתמש שלך' }, { status: 400 });
  const { data: free, error } = await a.rpc('username_available', { p_username: name });
  if (error) return Response.json({ error: 'לא הצלחנו לבדוק את השם. נסו שוב.' }, { status: 503 });
  if (!free) return Response.json({ error: 'שם המשתמש הזה תפוס, בחרו אחר' }, { status: 400 });

  const code = makeCode(key, user.id, name);
  const sent = await mailUser(user.id, 'account', `uname:${user.id}:${Date.now()}`, first => usernameCode(first, code, name), { mandatory: true });
  if (!sent) return Response.json({ error: 'לא הצלחנו לשלוח את הקוד למייל. נסו שוב בעוד כמה דקות.' }, { status: 503 });
  return Response.json({ ok: true });
}
