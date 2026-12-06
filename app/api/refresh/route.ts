// A signed-in user changed something shown on cached pages (profile photo):
// rebuild them on the next visit instead of waiting for the 60-second refresh.
import { revalidatePath } from 'next/cache';
import { admin, clientIp, limited } from '@/lib/server';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin();
  if (!a || !token) return Response.json({ ok: false }, { status: 400 });
  if (await limited(`refresh:${clientIp(req)}`, 20, 10 * 60e3)) return Response.json({ ok: false }, { status: 429 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user) return Response.json({ ok: false }, { status: 401 });
  revalidatePath('/', 'layout');
  return Response.json({ ok: true });
}
