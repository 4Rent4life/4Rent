// Sign in with email + password. It goes through the server so tries can be limited per address
// and per account, and the answer never says which part was wrong.
import { contactEmail } from '@/lib/mail';
import { anon, clientIp, limited } from '@/lib/server';

const WRONG = 'המייל או הסיסמה לא נכונים';   // never say which part was wrong

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({})) as { email?: string; password?: string };
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password)
    return Response.json({ error: WRONG }, { status: 400 });
  const address = email.trim().toLowerCase().slice(0, 254);
  if (await limited(`in:ip:${clientIp(req)}`, 20, 15 * 60e3) || await limited(`in:user:${address}`, 8, 15 * 60e3))
    return Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה.' }, { status: 429 });

  try {
    const c = anon();
    if (!c) { console.error('sign-in: NEXT_PUBLIC_SUPABASE_URL / ANON_KEY missing on the server'); return Response.json({ error: 'הכניסה לא זמינה כרגע. נסו שוב בעוד כמה דקות.' }, { status: 503 }); }
    const { data, error } = await c.auth.signInWithPassword({ email: address, password });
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
