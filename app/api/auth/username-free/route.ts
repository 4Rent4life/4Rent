// "Is this username free?" for the sign-up form, with an IP limit so it cannot be used to list
// the usernames of the site.
import { anon, clientIp, limited } from '@/lib/server';

export async function POST(req: Request) {
  const { username } = await req.json().catch(() => ({})) as { username?: string };
  if (typeof username !== 'string' || !username) return Response.json({ free: null }, { status: 400 });
  if (await limited(`ufree:ip:${clientIp(req)}`, 60, 10 * 60e3)) return Response.json({ free: null }, { status: 429 });
  const { data, error } = await (anon()?.rpc('username_available', { p_username: username.slice(0, 40) }) ?? Promise.resolve({ data: null, error: true }));
  return Response.json({ free: error ? null : !!data });
}
