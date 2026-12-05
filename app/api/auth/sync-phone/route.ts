// Copies the mobile number given at sign-up into the Supabase Auth user, so it
// shows in Authentication → Users too. Unverified (phone_confirmed_at stays empty);
// our own copy in profile_private stays the source of truth.
import { admin } from '@/lib/server';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin();
  if (!a || !token) return Response.json({ ok: false }, { status: 400 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ ok: false }, { status: 401 });
  if (user.phone) return Response.json({ ok: true });
  const { data: pp } = await a.from('profile_private').select('phone').eq('user_id', user.id).maybeSingle();
  if (!pp?.phone) return Response.json({ ok: true });
  // fails quietly when another account already holds this number
  const { error } = await a.auth.admin.updateUserById(user.id, { phone: pp.phone });
  if (error) console.warn('sync-phone:', error.message);
  return Response.json({ ok: !error });
}
