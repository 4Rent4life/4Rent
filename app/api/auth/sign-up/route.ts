// Sign-up, step 1: checks the "are you a person" token (Turnstile) and the IP limit, then creates
// the account with Supabase Auth, which emails the 6-digit code. The code itself is confirmed in
// the browser (lib/account.ts confirmEmail).
import { anon, clientIp, limited } from '@/lib/server';
import { turnstileOk } from '@/lib/turnstile';

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})) as { email?: string; password?: string; data?: Record<string, unknown>; token?: string };
  const ip = clientIp(req);
  if (await limited(`signup:ip:${ip}`, 10, 60 * 60e3)) return bad('נשלחו יותר מדי בקשות. נסו שוב בעוד כמה דקות.', 429);
  if (!(await turnstileOk(b.token, ip))) return bad('לא הצלחנו לוודא שאתם לא רובוט. רעננו את הדף ונסו שוב.');
  if (typeof b.email !== 'string' || typeof b.password !== 'string' || !b.data) return bad('חסרים פרטים.');
  const c = anon();
  if (!c) return bad('פתיחת חשבון לא זמינה כרגע. נסו שוב מאוחר יותר.', 503);
  const { data, error } = await c.auth.signUp({ email: b.email.trim(), password: b.password, options: { data: b.data } });
  if (error) {
    if (/database error/i.test(error.message)) return bad('לא הצלחנו לפתוח את החשבון. נסו שוב.');
    if (/rate limit|security purposes/i.test(error.message)) return bad('נשלחו יותר מדי קודים. נסו שוב בעוד כמה דקות.', 429);
    if (/password/i.test(error.message)) return bad('הסיסמה לא עומדת בדרישות: לפחות 8 תווים, עם אות וספרה.');
    return bad('לא הצלחנו לפתוח את החשבון. נסו שוב.');
  }
  // Supabase hides whether an email is taken: a known email comes back with no identities
  if (data.user && data.user.identities?.length === 0) return bad('כתובת המייל כבר רשומה. אפשר להיכנס, או לאפס סיסמה.');
  return Response.json({ ok: true });
}
