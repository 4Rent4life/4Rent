// Google sign-up, last step. Google gives a name and a verified email; the site still
// needs the mobile phone (revealed to the other side after payment), the terms
// acceptance and the marketing choice. Same checks as /api/account/details.
import { revalidatePath } from 'next/cache';
import { admin, clientIp, limited } from '@/lib/server';

const NAME_RE = /^[\p{L}][\p{L}\p{M}'’\- ]{0,29}$/u;
const TERMS_RE = /^[\w.-]{1,20}$/;

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin();
  if (!a || !token) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  if (await limited(`complete:${clientIp(req)}`, 20, 10 * 60e3)) return Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.' }, { status: 429 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });

  const body = await req.json().catch(() => ({})) as { first?: string; last?: string; phone?: string; terms_version?: string; marketing?: boolean };
  const first = String(body.first ?? '').trim(), last = String(body.last ?? '').trim();
  const terms = String(body.terms_version ?? '');
  let phone = String(body.phone ?? '').replace(/\D/g, '');
  if (!NAME_RE.test(first)) return Response.json({ error: 'כתבו שם פרטי (עד 30 אותיות)', field: 'first' }, { status: 400 });
  if (!NAME_RE.test(last)) return Response.json({ error: 'כתבו שם משפחה (עד 30 אותיות)', field: 'last' }, { status: 400 });
  if (/^05\d{8}$/.test(phone)) phone = '972' + phone.slice(1);
  if (!/^9725\d{8}$/.test(phone)) return Response.json({ error: 'כתבו מספר נייד ישראלי בן 10 ספרות, למשל 050-1234567', field: 'phone' }, { status: 400 });
  if (!TERMS_RE.test(terms)) return Response.json({ error: 'כדי לפתוח חשבון צריך לאשר את התקנון', field: 'terms' }, { status: 400 });

  if (user.phone !== phone) {
    const { error } = await a.auth.admin.updateUserById(user.id, { phone });
    if (error) {
      const taken = /already|exists|registered|unique/i.test(error.message);
      return Response.json({ error: taken ? 'המספר הזה כבר רשום בחשבון אחר' : 'לא הצלחנו לשמור את הטלפון. נסו שוב.', field: 'phone' }, { status: 400 });
    }
  }
  const now = new Date().toISOString();
  const [p1, p2] = await Promise.all([
    a.from('profiles').update({ first_name: first }).eq('id', user.id),
    a.from('profile_private').update({
      last_name: last, phone, terms_accepted_at: now, terms_version: terms,
      marketing_opt_in_at: body.marketing === true ? now : null,
    }).eq('user_id', user.id),
  ]);
  if (p1.error || p2.error) return Response.json({ error: 'לא הצלחנו לשמור. נסו שוב.' }, { status: 500 });
  await a.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, first_name: first, last_name: last, phone } }).catch(() => {});
  revalidatePath('/', 'layout');
  return Response.json({ ok: true });
}
