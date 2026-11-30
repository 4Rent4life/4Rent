// Server side of the booking flow: acting as the signed-in user, and the emails
// that go with each step. Every email has a dedupe key (see lib/mail.ts).
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { esc } from './server';
import { admin } from './server';
import { facts, layout, mailUser, siteUrl } from './mail';
import { rangeLong, shekels } from './booking';

const UNIT: Record<string, string> = { day: 'ליום', weekend: 'לסופ״ש', week: 'לשבוע', event: 'לאירוע' };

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
  item_title: string; price_unit: string; owner_name: string; renter_name: string;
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

/** Links point to the site the request came from (a test copy links to itself). */
const link = (id: number, base = siteUrl()) => `${base}/bookings/${id}`;
export const originOf = (req: Request) => { try { return new URL(req.url).origin; } catch { return siteUrl(); } };
const hello = (n: string) => (n ? `שלום ${esc(n)},` : 'שלום,');

/** New request → the owner. */
export async function mailNewRequest(id: number, base = siteUrl()) {
  const b = await info(id);
  if (!b) return;
  await mailUser(b.owner_id, 'booking_request', `request:${id}`, first => {
    const subject = `בקשה חדשה: ${b.item_title}`;
    const body = `<p>${hello(first)}</p><p><b>${esc(b.renter_name)}</b> רוצה לשכור ממך את <b>${esc(b.item_title)}</b>. הפריט פנוי בתאריכים האלה?</p>
      ${facts([['תאריכים', rangeLong(b.first, b.last)], ['מחיר ההשכרה', shekels(b.price_agorot)], ['תקבלו באיסוף', shekels(b.pay_owner_agorot)]])}
      ${b.request_message ? `<p style="margin:12px 0 0;padding:12px 14px;background:#F4F1EC;border-radius:12px">״${esc(b.request_message)}״</p>` : ''}
      <p>יש לך 24 שעות לאשר או לדחות. השוכר לא משלם כלום עד שתאשר.</p>`;
    return {
      subject, html: layout(subject, body, { label: 'לאישור או דחייה', href: link(id, base) }),
      text: `${b.renter_name} רוצה לשכור את ${b.item_title} (${rangeLong(b.first, b.last)}). לאישור או דחייה: ${link(id, base)}`,
    };
  });
}

/** A status change → the other side. */
export async function mailTransition(id: number, to: string, base = siteUrl()) {
  const b = await info(id);
  if (!b) return;
  const owner = b.owner_name || 'בעל הפריט', renter = b.renter_name || 'השוכר';
  const dates = rangeLong(b.first, b.last);
  if (to === 'approved') {
    await mailUser(b.renter_id, 'booking_update', `approved:${id}`, first => {
      const subject = `${owner} אישר/ה: ${b.item_title} פנוי בתאריכים שביקשת`;
      const body = `<p>${hello(first)}</p><p>חדשות טובות! <b>${esc(owner)}</b> אישר/ה שהפריט <b>${esc(b.item_title)}</b> פנוי ב${esc(dates)}.</p>
        <p>הצ'אט ביניכם פתוח עכשיו באתר, אפשר לתאם שם את האיסוף.</p>
        ${facts([['מחיר ההשכרה', shekels(b.price_agorot)], ['מקדמת שירות באתר', shekels(b.deposit_agorot)], [`ל${owner} באיסוף`, shekels(b.pay_owner_agorot)]])}`;
      return { subject, html: layout(subject, body, { label: `לצ'אט עם ${owner}`, href: link(id, base) }), text: `${owner} אישר/ה את ${b.item_title} ל${dates}. לצ'אט: ${link(id, base)}` };
    });
  } else if (to === 'declined') {
    await mailUser(b.renter_id, 'booking_update', `declined:${id}`, first => {
      const subject = `${b.item_title} לא פנוי בתאריכים שביקשת`;
      const body = `<p>${hello(first)}</p><p>${esc(owner)} לא יכול/ה להשכיר את <b>${esc(b.item_title)}</b> ב${esc(dates)}. לא חויבת בכלום.</p><p>יש באתר עוד פריטים דומים, אולי אחד מהם פנוי.</p>`;
      return { subject, html: layout(subject, body, { label: 'לחיפוש פריט אחר', href: base + '/#items' }), text: `${b.item_title} לא פנוי ב${dates}. לא חויבת.` };
    });
  } else if (to === 'cancelled_by_renter') {
    await mailUser(b.owner_id, 'booking_update', `cancel-r:${id}`, first => {
      const subject = `${renter} ביטל/ה את ההזמנה של ${b.item_title}`;
      const body = `<p>${hello(first)}</p><p>${esc(renter)} ביטל/ה את ההזמנה ל${esc(dates)}. התאריכים פנויים שוב להזמנות אחרות.</p>`;
      return { subject, html: layout(subject, body, { label: 'להזמנות שלי', href: `${base}/bookings` }), text: `${renter} ביטל/ה את ההזמנה של ${b.item_title} (${dates}).` };
    });
  } else if (to === 'cancelled_by_owner') {
    await mailUser(b.renter_id, 'booking_update', `cancel-o:${id}`, first => {
      const subject = `${owner} ביטל/ה את ההזמנה של ${b.item_title}`;
      const body = `<p>${hello(first)}</p><p>מצטערים, ${esc(owner)} ביטל/ה את ההזמנה ל${esc(dates)}. אם שילמת מקדמת שירות, היא תוחזר במלואה.</p>`;
      return { subject, html: layout(subject, body, { label: 'לחיפוש פריט אחר', href: base + '/#items' }), text: `${owner} ביטל/ה את ההזמנה של ${b.item_title}.` };
    });
  }
}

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
  await mailUser(to, 'booking_update', `msg:${id}:${to}:${slot}`, first => {
    const subject = `הודעה חדשה מ${from} על ${b.item_title}`;
    const body = `<p>${hello(first)}</p><p><b>${esc(from)}</b> כתב/ה לך:</p>
      <p style="margin:8px 0;padding:12px 14px;background:#E7F6EC;border-radius:12px">${esc(text.slice(0, 400))}${text.length > 400 ? '…' : ''}</p>`;
    return { subject, html: layout(subject, body, { label: 'לתשובה בצ\'אט', href: link(id, base) }), text: `${from}: ${text.slice(0, 400)}\n${link(id, base)}` };
  });
}

/**
 * Scheduled job (every 5 minutes): reminders to owners who have not answered
 * (after 1, 6 and 18 hours), expire requests after 24 hours and tell the renter.
 */
export async function runBookingJobs() {
  const a = admin();
  if (!a) return { reminders: 0, expired: 0 };
  await a.rpc('expire_overdue_bookings');
  let reminders = 0, expired = 0;

  const { data: waiting } = await a.from('bookings').select('id, created_at, reminders_sent, owner_id').eq('status', 'requested');
  for (const w of waiting ?? []) {
    const hours = (Date.now() - Date.parse(w.created_at)) / 36e5;
    const due = hours >= 18 ? 3 : hours >= 6 ? 2 : hours >= 1 ? 1 : 0;
    if (due <= w.reminders_sent) continue;
    const b = await info(w.id);
    if (!b) continue;
    const left = Math.max(1, Math.round(24 - hours));
    const sent = await mailUser(w.owner_id, 'reminder', `remind:${w.id}:${due}`, first => {
      const subject = `תזכורת: ${b.renter_name || 'שוכר'} מחכה לתשובה על ${b.item_title}`;
      const body = `<p>${hello(first)}</p><p>הבקשה ל${esc(rangeLong(b.first, b.last))} עדיין מחכה לך. נשארו כ-${left} שעות לפני שהיא פגה.</p>`;
      return { subject, html: layout(subject, body, { label: 'לאישור או דחייה', href: link(w.id) }), text: `${b.item_title}: הבקשה מחכה לתשובה. ${link(w.id)}` };
    });
    await a.from('bookings').update({ reminders_sent: due }).eq('id', w.id);
    if (sent) reminders++;
  }

  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const { data: gone } = await a.from('bookings').select('id, renter_id, owner_id').eq('status', 'expired').gte('created_at', since);
  for (const g of gone ?? []) {
    const b = await info(g.id);
    if (!b) continue;
    const ok = await mailUser(g.renter_id, 'booking_update', `expired:${g.id}`, first => {
      const subject = `לא התקבלה תשובה על ${b.item_title}`;
      const body = `<p>${hello(first)}</p><p>${esc(b.owner_name || 'בעל הפריט')} לא ענה/תה תוך 24 שעות, אז הבקשה פגה. לא חויבת בכלום.</p><p>אולי פריט דומה באזור פנוי בתאריכים שלך?</p>`;
      return { subject, html: layout(subject, body, { label: 'לחיפוש פריט אחר', href: siteUrl() + '/#items' }), text: `הבקשה על ${b.item_title} פגה. לא חויבת.` };
    });
    if (ok) expired++;
    // and the owner: a missed request, kindly
    await mailUser(g.owner_id, 'booking_update', `expired-owner:${g.id}`, first => {
      const renter = b.renter_name || 'שוכר';
      const subject = `פספסת בקשה מ${renter} על ${b.item_title}`;
      const body = `<p>${hello(first)}</p><p>${esc(renter)} רצה לשכור את <b>${esc(b.item_title)}</b> ל${esc(rangeLong(b.first, b.last))}, אבל הבקשה פגה כי לא התקבלה תשובה תוך 24 שעות.</p>
        <p>שוכרים בוחרים בעלי פריטים שעונים מהר. בפעם הבאה שתגיע בקשה, אפשר לאשר או לדחות בלחיצה אחת, גם מהטלפון.</p>
        <p style="font-size:14px;color:#6B5A4E">הפריט כבר לא זמין לתקופה? אפשר להשהות אותו ב״ההזמנות שלי״ ← ״הפריטים שלי״, ואז לא יגיעו בקשות.</p>`;
      return { subject, html: layout(subject, body, { label: 'להזמנות שלי', href: `${siteUrl()}/bookings` }), text: `הבקשה של ${renter} על ${b.item_title} פגה בלי תשובה. ${siteUrl()}/bookings` };
    });
  }
  return { reminders, expired };
}

export { UNIT };
