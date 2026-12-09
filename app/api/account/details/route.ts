// Personal area: change first name, last name and mobile phone.
// The phone goes through Supabase Auth first (the auth trigger copies it into
// profile_private), so both copies always agree. A number that already belongs
// to another account is refused.
import { revalidatePath } from 'next/cache';
import { admin, clientIp, limited } from '@/lib/server';

const NAME_RE = /^[\p{L}][\p{L}\p{M}'’\- ]{0,29}$/u;

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin();
  if (!a || !token) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  if (await limited(`details:${clientIp(req)}`, 20, 10 * 60e3)) return Response.json({ error: 'יותר מדי שינויים. נסו שוב בעוד כמה דקות.' }, { status: 429 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });

  const body = await req.json().catch(() => ({})) as { first?: string; last?: string; phone?: string };
  const first = String(body.first ?? '').trim(), last = String(body.last ?? '').trim();
  let phone = String(body.phone ?? '').replace(/\D/g, '');
  if (!NAME_RE.test(first)) return Response.json({ error: 'כתבו שם פרטי (עד 30 אותיות)', field: 'first' }, { status: 400 });
  if (!NAME_RE.test(last)) return Response.json({ error: 'כתבו שם משפחה (עד 30 אותיות)', field: 'last' }, { status: 400 });
  if (/^05\d{8}$/.test(phone)) phone = '972' + phone.slice(1);
  if (!/^9725\d{8}$/.test(phone)) return Response.json({ error: 'מספר נייד ישראלי, למשל 050-1234567', field: 'phone' }, { status: 400 });

  const { data: pp } = await a.from('profile_private').select('phone').eq('user_id', user.id).maybeSingle();
  if (pp?.phone !== phone || user.phone !== phone) {
    const { error } = await a.auth.admin.updateUserById(user.id, { phone });
    if (error) {
      const taken = /already|exists|registered|unique/i.test(error.message);
      return Response.json({ error: taken ? 'המספר הזה כבר רשום בחשבון אחר' : 'לא הצלחנו לשמור את הטלפון. נסו שוב.', field: 'phone' }, { status: 400 });
    }
    // the auth trigger copies it; set it directly too in case the trigger skipped (same value)
    await a.from('profile_private').update({ phone }).eq('user_id', user.id);
  }
  const [p1, p2] = await Promise.all([
    a.from('profiles').update({ first_name: first }).eq('id', user.id),
    a.from('profile_private').update({ last_name: last }).eq('user_id', user.id),
  ]);
  if (p1.error || p2.error) return Response.json({ error: 'לא הצלחנו לשמור. נסו שוב.' }, { status: 500 });
  await a.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, first_name: first, last_name: last, phone } }).catch(() => {});
  revalidatePath('/', 'layout');      // the first name shows on cards and the owner page
  return Response.json({ ok: true });
}
