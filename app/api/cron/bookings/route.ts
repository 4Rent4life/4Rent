// Called by the database every 5 minutes (pg_cron + pg_net, see migration 9)
// with the shared secret CRON_SECRET: reminders to owners, expiry emails.
import { timingSafeEqual } from 'node:crypto';
import { runBookingJobs } from '@/lib/booking-server';

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function POST(req: Request) {
  const want = process.env.CRON_SECRET, got = req.headers.get('x-cron-key') ?? '';
  if (!want || !same(got, want)) return Response.json({ error: 'forbidden' }, { status: 403 });
  const r = await runBookingJobs();
  return Response.json({ ok: true, ...r });
}
