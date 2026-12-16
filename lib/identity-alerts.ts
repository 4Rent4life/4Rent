// Email to the staff (ADMIN_EMAIL) when a user's ID check lands in manual approval because
// the ID number is already registered to another user (identity_review_queue, written by the
// didit-webhook edge function). Runs from the 5-minute cron (app/api/cron/bookings): one
// email per user and Didit session, with the reason and a button to the user's admin card,
// where staff approve or reject. The full ID number stays in the admin; the email shows only
// its last 4 digits.
import 'server-only';
import { admin, esc } from './server';
import { mailStaff, siteUrl } from './mail';
import { userHref } from './admin-types';

type Q = { user_id: string; document_number: string; first_name: string | null; last_name: string | null; existing_user_id: string | null; didit_session_id: string | null; created_at: string };
type P = { id: string; first_name: string | null; last_name: string | null; username: string | null };

/** The email's subject, body and text, built from the waiting row (pure, tested). */
export function duplicateIdMail(q: Q, who: P | null, holder: P | null, base: string) {
  const name = (p: P | null, fallback: string) => (p ? `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || p.username || fallback : fallback);
  const user = name(who, `${q.first_name ?? ''} ${q.last_name ?? ''}`.trim() || 'משתמש');
  const other = holder ? `${name(holder, 'משתמש אחר')}${holder.username ? ` (${holder.username})` : ''}` : 'משתמש אחר';
  const tail = q.document_number.slice(-4);
  const link = `${base}${userHref(q.user_id)}`;
  const subject = `ת״ז כפולה מחכה לאישור - ${user}`;
  const reason = `${user} עבר/ה אימות זהות, אבל מספר הת״ז (מסתיים ב-${tail}) כבר רשום אצל ${other}. לכן האימות לא אושר אוטומטית.`;
  const html = `<p>${esc(reason)}</p><p>בכרטיס המשתמש אפשר לראות את מספר הת״ז המלא ולאשר או לדחות.</p>`;
  const text = `${reason}\nלאישור או דחייה בכרטיס המשתמש: ${link}`;
  return { subject, html, text, title: 'ת״ז כפולה מחכה לאישור ידני', cta: { label: 'לכרטיס המשתמש', href: link } };
}

/** Sends the alert for every waiting duplicate that has not had one yet. Returns how many went out. */
export async function runIdentityAlerts() {
  const a = admin();
  if (!a) return 0;
  const { data: queue } = await a.from('identity_review_queue')
    .select('user_id, document_number, first_name, last_name, existing_user_id, didit_session_id, created_at');
  let sent = 0;
  for (const q of (queue ?? []) as Q[]) {
    const key = `id-dup:${q.user_id}:${q.didit_session_id ?? q.created_at}`;
    const { data: done } = await a.from('notification_log').select('status').like('dedupe_key', `${key}:%`);
    if ((done ?? []).some(d => d.status === 'sent') || (done ?? []).length >= 3) continue;   // sent, or gave up after 3 tries
    const ids = [q.user_id, q.existing_user_id].filter(Boolean) as string[];
    const { data: people } = await a.from('profile_private').select('user_id, last_name, username').in('user_id', ids);
    const { data: pub } = await a.from('profiles').select('id, first_name').in('id', ids);
    const P = (id: string | null): P | null => {
      if (!id) return null;
      const pp = (people ?? []).find(p => p.user_id === id), pr = (pub ?? []).find(p => p.id === id);
      return pp || pr ? { id, first_name: pr?.first_name ?? null, last_name: pp?.last_name ?? null, username: pp?.username ?? null } : null;
    };
    const m = duplicateIdMail(q, P(q.user_id), P(q.existing_user_id), siteUrl());
    if (await mailStaff(m.subject, m.html, m.text, { title: m.title, cta: m.cta, dedupe: key })) sent++;
  }
  return sent;
}
