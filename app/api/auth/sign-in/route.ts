// Sign in with username or email + password. The browser never learns the email behind a
// username: we look it up here and sign in on the user's behalf, then hand back the session.
import { contactEmail } from '@/lib/mail';
import { anon, clientIp, emailForUsername, limited } from '@/lib/server';

const WRONG = 'שם המשתמש/המייל או הסיסמה לא נכונים';   // never say which part was wrong

export async function POST(req: Request) {
  const { username, password } = await req.json().catch(() => ({})) as { username?: string; password?: string };
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password)
    return Response.json({ error: WRONG }, { status: 400 });
  const name = username.trim().toLowerCase().slice(0, 254);   // a username, or an email (usernames can't contain @)
  const tooMany = () => Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה.' }, { status: 429 });
  if (await limited(`in:ip:${clientIp(req)}`, 20, 15 * 60e3)) return tooMany();

  try {
    const email = name.includes('@') ? name : await emailForUsername(name);
    // counted per account, so username and email share one allowance
    if (await limited(`in:user:${email ?? name}`, 8, 15 * 60e3)) return tooMany();
    const c = anon();
    if (!c) { console.error('sign-in: NEXT_PUBLIC_SUPABASE_URL / ANON_KEY missing on the server'); return Response.json({ error: 'הכניסה לא זמינה כרגע. נסו שוב בעוד כמה דקות.' }, { status: 503 }); }
    if (!email) { console.warn('sign-in failed: no verified account for this name'); return Response.json({ error: WRONG }, { status: 401 }); }
    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      // the reason goes to the server log only (never the password or the email)
      console.warn('sign-in failed:', error?.code ?? 'no session', error?.status ?? '', error?.message ?? '');
      // suspended by staff (Supabase ban): say so, the password was right
      if (error?.code === 'user_banned' || /banned/i.test(error?.message ?? ''))
        return Response.json({ error: `החשבון הושעה. לבירור אפשר לכתוב לנו: ${contactEmail()}` }, { status: 403 });
      return Response.json({ error: WRONG }, { status: 401 });
    }
    return Response.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
  } catch (e) {
    console.error('sign-in:', e);
    return Response.json({ error: 'הכניסה לא זמינה כרגע. נסו שוב בעוד כמה דקות.' }, { status: 503 });
  }
}
