// Personal area: a signed-in user deletes their own account (lib/account-delete-server.ts).
// Nothing is destroyed: staff can bring the account back from the admin.
import { revalidatePath } from 'next/cache';
import { deleteAccount } from '@/lib/account-delete-server';
import { admin, clientIp, limited } from '@/lib/server';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin();
  if (!a || !token) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  if (await limited(`delete:${clientIp(req)}`, 5, 10 * 60e3)) return Response.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.' }, { status: 429 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  const error = await deleteAccount(a, user.id);
  if (error) return Response.json({ error }, { status: 400 });
  revalidatePath('/', 'layout');      // the listings leave the site
  return Response.json({ ok: true });
}
