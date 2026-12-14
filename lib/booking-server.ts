// Server side of the booking flow: acting as the signed-in user, and the emails
// that go with each step. Every email has a dedupe key (see lib/mail.ts).
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { admin } from './server';
import * as T from './email-templates';
import { mailUser, siteUrl } from './mail';

const UNIT: Record<string, string> = { day: 'ליום', week: 'לשבוע' };

/** A Supabase client that acts as the user behind this request (RLS and RPC rules apply). */
export function asUser(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

type Info = {
  id: number; status: string; owner_id: string; renter_id: string; first: string; last: string;
  price_agorot: number; deposit_agorot: number; pay_owner_agorot: number; request_message: string;
  created_at: string; reminders_sent: number; owner_read_at: string | null; renter_read_at: string | null;
  item_title: string; price_unit: string; owner_name: string; renter_name: string; item_id: number;
};

async function info(id: number): Promise<Info | null> {
  const a = admin();
  if (!a) return null;
  const { data: b } = await a.from('bookings').select('*, items(title, price_unit)').eq('id', id).maybeSingle();
  if (!b) return null;
  const { data: names } = await a.from('profiles').select('id, first_name').in('id', [b.owner_id, b.renter_id]);
  const name = (uid: string) => names?.find(n => n.id === uid)?.first_name ?? '';
  const [lo, hi] = (b.during as string).slice(1, -1).split(',');
  const last = new Date(Date.parse(`${hi}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const item = b.items as { title: string; price_unit: string };
  return {
    ...b, first: lo, last, item_title: item.title, price_unit: item.price_unit,
    owner_name: name(b.owner_id), renter_name: name(b.renter_id),
  } as Info;
}

// Email links always use the real domain, never the address the request came from (a preview).
export const originOf = (_req: Request) => siteUrl();

/** New request → the owner. */
export async function mailNewRequest(id: number, base = siteUrl()) {
  const b = await info(id);
  if (!b) return;
  await mailUser(b.owner_id, 'booking_request', `request:${id}`, first => T.newRequest(b, first, base));
}

/** A status change → the other side. (Links point to the site the request came from.) */
export async function mailTransition(id: number, to: string, base = siteUrl()) {
  const b = await info(id);
  if (!b) return;
  if (to === 'approved') await mailUser(b.renter_id, 'booking_update', `approved:${id}`, first => T.approved(b, first, base));
  else if (to === 'declined') await mailUser(b.renter_id, 'booking_update', `declined:${id}`, first => T.declined(b, first, base));
  else if (to === 'cancelled_by_renter') await mailUser(b.owner_id, 'booking_update', `cancel-r:${id}`, first => T.cancelledByRenter(b, first, base));
  else if (to === 'cancelled_by_owner') await mailUser(b.renter_id, 'booking_update', `cancel-o:${id}`, first => T.cancelledByOwner(b, first, base));
  else if (to === 'paid') {
    await mailUser(b.renter_id, 'booking_update', `paid:${id}`, first => T.paidToRenter(b, first, base));
    await mailUser(b.owner_id, 'booking_update', `paid-owner:${id}`, first => T.paidToOwner(b, first, base));
  }
}

/** After an approval: the other waiting requests for the same dates were declined by the database; tell those renters. */
export async function mailAutoDeclined(approvedId: number, base = siteUrl()) {
  const a = admin();
  if (!a) return;
  const { data: me } = await a.from('bookings').select('item_id, during').eq('id', approvedId).maybeSingle();
  if (!me) return;
  const { data: rows } = await a.from('bookings').select('id, during').eq('item_id', me.item_id).eq('status', 'declined')
    .neq('id', approvedId).gt('responded_at', new Date(Date.now() - 60_000).toISOString());
  // "[2026-12-10,2026-12-13)": the database already decided who overlaps; this only picks those declined by this approval
  const [lo, hi] = (me.during as string).slice(1, -1).split(',');
  const overlaps = (d: string) => { const [l, h] = d.slice(1, -1).split(','); return l < hi && lo < h; };
  for (const r of (rows ?? []).filter(r => overlaps(r.during as string))) { const d = await info(r.id as number); if (d) await mailUser(d.renter_id, 'booking_update', `declined:${d.id}`, first => T.bookedMeanwhile(d, first, base)); }
}

/**
 * How the operating fees are paid online. 'test': a pretend payment (no money moves),
 * on local dev and Netlify deploy previews. 'off': not available yet (the live site).
 * Set at build time in next.config.ts (PAYMENTS_MODE overrides).
 */
export const paymentsMode = () => (process.env.NEXT_PUBLIC_PAYMENTS_MODE ?? 'off') as 'test' | 'off';

/**
 * New chat message → the other side, but calmly: not while they are looking at
 * the chat (read in the last 2 minutes), and at most one email per 30 minutes per chat.
 */
export async function mailNewMessage(id: number, senderId: string, text: string, base = siteUrl()) {
  const b = await info(id);
  if (!b) return;
  const toOwner = senderId === b.renter_id;
  const to = toOwner ? b.owner_id : b.renter_id;
  const theirRead = toOwner ? b.owner_read_at : b.renter_read_at;
  if (theirRead && Date.now() - Date.parse(theirRead) < 2 * 60e3) return;
  const from = (toOwner ? b.renter_name : b.owner_name) || 'הצד השני';
  const slot = Math.floor(Date.now() / (30 * 60e3));
  await mailUser(to, 'booking_update', `msg:${id}:${to}:${slot}`, first => T.newMessage(b, first, base, from, text));
}

/**
 * Scheduled job (every 5 minutes): reminders to owners who have not answered
 * (after 1, 6 and 18 hours), expire requests after 24 hours and tell both sides, and ask
 * both sides to rate a finished rental they have not rated (after 1 and 3 days).
 */
export async function runBookingJobs() {
  const a = admin();
  if (!a) return { reminders: 0, expired: 0, rateAsks: 0, handoverAsks: 0 };
  await a.rpc('expire_overdue_bookings');
  let reminders = 0, expired = 0;
  const base = siteUrl();

  const { data: waiting } = await a.from('bookings').select('id, created_at, reminders_sent, owner_id').eq('status', 'requested');
  for (const w of waiting ?? []) {
    const hours = (Date.now() - Date.parse(w.created_at)) / 36e5;
    const due = hours >= 18 ? 3 : hours >= 6 ? 2 : hours >= 1 ? 1 : 0;
    if (due <= w.reminders_sent) continue;
    const b = await info(w.id);
    if (!b) continue;
    const left = Math.max(1, Math.round(24 - hours));
    const sent = await mailUser(w.owner_id, 'reminder', `remind:${w.id}:${due}`, first => T.reminder(b, first, base, left));
    await a.from('bookings').update({ reminders_sent: due }).eq('id', w.id);
    if (sent) reminders++;
  }

  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const { data: gone } = await a.from('bookings').select('id, renter_id, owner_id').eq('status', 'expired').gte('created_at', since);
  for (const g of gone ?? []) {
    const b = await info(g.id);
    if (!b) continue;
    if (await mailUser(g.renter_id, 'booking_update', `expired:${g.id}`, first => T.expiredToRenter(b, first, base))) expired++;
    await mailUser(g.owner_id, 'booking_update', `expired-owner:${g.id}`, first => T.expiredToOwner(b, first, base));
  }
  // finished rentals not rated yet: a reminder a day and three days after the return, per side
  let rateAsks = 0;
  const tenDays = new Date(Date.now() - 10 * 864e5).toISOString();
  const { data: done } = await a.from('bookings').select('id, renter_id, owner_id, completed_at').eq('status', 'completed').gte('completed_at', tenDays);
  for (const d of done ?? []) {
    const days = (Date.now() - Date.parse(d.completed_at)) / 864e5;
    const round = days >= 3 ? 2 : days >= 1 ? 1 : 0;
    if (!round) continue;
    const { data: rated } = await a.from('reviews').select('reviewer_id').eq('booking_id', d.id);
    const b = await info(d.id);
    if (!b) continue;
    for (const [uid, renter] of [[d.renter_id, true], [d.owner_id, false]] as const) {
      if (rated?.some(r => r.reviewer_id === uid)) continue;
      if (await mailUser(uid, 'reminder', `rate:${d.id}:${uid}:${round}`, first => T.rateReminder(b, first, base, renter))) rateAsks++;
    }
  }
  // a sent handover / return report nobody answered: remind the other side 2 and 16 hours after
  // it was sent (the 24-hour fallback in the database moves the booking on after that)
  let handoverAsks = 0;
  const { data: open } = await a.from('handover_reports').select('booking_id, stage, side, submitted_at, bookings(status, owner_id, renter_id)').is('answer', null);
  for (const r of (open ?? []) as unknown as { booking_id: number; stage: 'pickup' | 'return'; side: 'owner' | 'renter'; submitted_at: string; bookings: { status: string; owner_id: string; renter_id: string } | null }[]) {
    const bk = r.bookings;
    if (!bk || bk.status !== (r.stage === 'pickup' ? 'paid' : 'picked_up')) continue;
    const hours = (Date.now() - Date.parse(r.submitted_at)) / 36e5;
    const round = hours >= 16 ? 2 : hours >= 2 ? 1 : 0;
    if (!round || hours >= 24) continue;
    const b = await info(r.booking_id);
    if (!b) continue;
    const to = r.side === 'owner' ? bk.renter_id : bk.owner_id;
    const key = `handover:${r.booking_id}:${r.stage}:${r.side}:${Date.parse(r.submitted_at)}:${round}`;
    if (await mailUser(to, 'reminder', key, first => T.handoverReminder(b, first, base, r.stage, r.side === 'owner', Math.max(1, Math.round(24 - hours))))) handoverAsks++;
  }
  return { reminders, expired, rateAsks, handoverAsks };
}
export { UNIT };
