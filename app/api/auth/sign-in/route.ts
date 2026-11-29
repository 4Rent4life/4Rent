// Sign in with username + password. The browser never learns the email behind a
// username: we look it up here and sign in on the user's behalf, then hand back the session.
import { anon, clientIp, emailForUsername, limited } from '@/lib/server';

const WRONG = 'שם המשתמש או הסיסמה לא נכונים';   // never say which part was wrong

export async function POST(req: Request) {
  const { username, password } = await req.json().catch(() => ({})) as { username?: string; password?: string };
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password)
    return Response.json({ error: WRONG }, { status: 400 });
  const name = username.trim().toLowerCase().slice(0, 40);
  if (limited(`in:ip:${clientIp(req)}`, 20, 15 * 60e3) || limited(`in:user:${name}`, 8, 15 * 60e3))
    return Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה.' }, { status: 429 });

  try {
    const email = await emailForUsername(name);
    const c = anon();
    if (!email || !c) return Response.json({ error: WRONG }, { status: 401 });
    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (error || !data.session) return Response.json({ error: WRONG }, { status: 401 });
    return Response.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
  } catch (e) {
    console.error('sign-in:', e);
    return Response.json({ error: 'הכניסה לא זמינה כרגע. נסו שוב בעוד כמה דקות.' }, { status: 503 });
  }
}
