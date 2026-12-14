// Outgoing email (server only). SMTP when configured (the same Gmail account the
// project uses for Supabase Auth emails), else Resend, else it is only logged.
// Every send goes through notification_log with a dedupe key, so a retry or a
// double click never sends the same email twice. Demo accounts (@*.test) never get mail.
import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import { admin, esc } from './server';

type Mail = { to: string; subject: string; html: string; text: string };

let transport: Transporter | null = null;
function smtp() {
  const host = process.env.SMTP_HOST, user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  transport ??= nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  return transport;
}

// One momentary SMTP/API hiccup must not lose an email: try up to 3 times, 1.5 s and 4 s apart.
const RETRY_WAIT = [1500, 4000];
async function deliver(m: Mail) {
  let r = await deliverOnce(m);
  for (const wait of RETRY_WAIT) {
    if (r.ok || r.error === 'not configured') break;
    await new Promise(res => setTimeout(res, wait));
    r = await deliverOnce(m);
  }
  return r;
}

async function deliverOnce(m: Mail): Promise<{ ok: boolean; ref?: string; error?: string }> {
  const from = process.env.MAIL_FROM || (process.env.SMTP_USER ? `4Rent <${process.env.SMTP_USER}>` : '4Rent <onboarding@resend.dev>');
  const t = smtp();
  if (t) {
    try { const r = await t.sendMail({ from, to: m.to, subject: m.subject, html: m.html, text: m.text }); return { ok: true, ref: r.messageId }; }
    catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
  }
  const key = process.env.RESEND_API_KEY;
  if (key) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: process.env.ALERT_FROM || from, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
    });
    const j = await r.json().catch(() => ({})) as { id?: string; message?: string };
    return r.ok ? { ok: true, ref: j.id } : { ok: false, error: j.message ?? String(r.status) };
  }
  console.warn('mail: no SMTP_* or RESEND_API_KEY set, not sent:', m.subject);
  return { ok: false, error: 'not configured' };
}

/** Send one ready email to an address (used by the email test route). */
export const sendTo = (to: string, m: { subject: string; html: string; text: string }) => deliver({ to, ...m });

type MailEvent = 'booking_request' | 'booking_update' | 'reminder' | 'listing_update' | 'account';

/**
 * Sends one email to a user, at most once per dedupe key. Respects the user's
 * notification preferences (email must be among the channels for this event),
 * unless mandatory (security and account notices).
 */
export async function mailUser(userId: string, event: MailEvent, dedupe: string, build: (firstName: string) => Mail | Omit<Mail, 'to'>, opts?: { mandatory?: boolean }) {
  const a = admin();
  if (!a) return false;
  const [{ data: pp }, { data: p }, { data: pref }] = await Promise.all([
    a.from('profile_private').select('email, email_verified_at').eq('user_id', userId).maybeSingle(),
    a.from('profiles').select('first_name').eq('id', userId).maybeSingle(),
    a.from('notification_prefs').select('channels').eq('user_id', userId).eq('event', event).maybeSingle(),
  ]);
  const email = pp?.email as string | undefined;
  if (!email || !pp?.email_verified_at || /\.test$/i.test(email)) return false;
  if (!previewMayMail(email)) { console.warn('mailUser: preview deploy, not mailing a real user', event); return false; }
  if (!opts?.mandatory && pref && Array.isArray(pref.channels) && !pref.channels.includes('email')) return false;

  // claim the dedupe key first: a second call with the same key stops here, unless the earlier
  // send failed for good (then this call takes over and tries again)
  const { error: claim } = await a.from('notification_log').insert({ user_id: userId, event, channel: 'email', status: 'queued', dedupe_key: dedupe });
  if (claim) {
    const { data: retake } = await a.from('notification_log').update({ status: 'queued', error: null })
      .eq('dedupe_key', dedupe).eq('status', 'failed').select('id');
    if (!retake?.length) return false;
  }
  const m = { to: email, ...build(p?.first_name ?? '') } as Mail;
  const r = await deliver(m);
  await a.from('notification_log').update({ status: r.ok ? 'sent' : 'failed', provider_ref: r.ref ?? null, error: r.error?.slice(0, 500) ?? null })
    .eq('dedupe_key', dedupe);
  if (!r.ok) console.error('mail failed:', event, r.error);
  return r.ok;
}

/**
 * Staff alert to every address in ADMIN_EMAIL. Each send is written to
 * notification_log (status + error), so a missing email can be traced.
 */
export async function mailStaff(subject: string, bodyHtml: string, text: string,
  opts?: { title?: string; cta?: { label: string; href: string }; dedupe?: string }) {
  const to = (process.env.ADMIN_EMAIL ?? '').split(',').map(t => t.trim()).filter(Boolean);
  const a = admin();
  const note = async (key: string, status: string, ref?: string, error?: string) => {
    if (!a) return;
    await a.from('notification_log').upsert({ user_id: null, event: 'listing_update', channel: 'email', status, dedupe_key: key, provider_ref: ref ?? null, error: error?.slice(0, 500) ?? null }, { onConflict: 'dedupe_key' });
  };
  if (!to.length) { console.error('mailStaff: ADMIN_EMAIL is not set'); await note(`${opts?.dedupe ?? 'staff'}:${Date.now()}`, 'failed', undefined, 'ADMIN_EMAIL is not set'); return false; }
  const html = layout(opts?.title ?? subject, bodyHtml, opts?.cta, 'קיבלתם את המייל כי אתם מוגדרים כמנהלים של 4Rent (ADMIN_EMAIL).');
  const results = await Promise.all(to.map(async (addr, i) => {
    const r = await deliver({ to: addr, subject, html, text });
    if (!r.ok) console.error('mailStaff failed:', r.error);
    await note(`${opts?.dedupe ?? 'staff'}:${i}:${Date.now()}`, r.ok ? 'sent' : 'failed', r.ref, r.error);
    return r.ok;
  }));
  return results.every(Boolean);
}

// ---------------------------------------------------------------------------
// Template: one simple, accessible RTL layout for every email
// ---------------------------------------------------------------------------
/** Where people can write to us (CONTACT_EMAIL, else the first ADMIN_EMAIL). */
export const contactEmail = () => process.env.CONTACT_EMAIL || (process.env.ADMIN_EMAIL ?? '').split(',')[0].trim();

/** The public address used in every email link. Always the real domain: a link built from a
 *  deploy preview or a *.netlify.app address must never reach a user. */
export const CANONICAL_URL = 'https://www.4rentnow.co.il';
export const siteUrl = () => {
  for (const v of [process.env.SITE_URL, process.env.URL]) {
    try { if (v && !new URL(v).host.endsWith('netlify.app')) return v.replace(/\/$/, ''); } catch { /* skip */ }
  }
  return CANONICAL_URL;
};

/** Netlify deploy context, baked in at build (see next.config.ts). Empty on local dev. */
const deployContext = () => process.env.DEPLOY_CONTEXT ?? '';
/** On a deploy preview or branch deploy (which share the live database), email only test accounts. */
export const previewMayMail = (email: string) => {
  const c = deployContext();
  if (!c || c === 'production') return true;
  const allow = (process.env.PREVIEW_MAIL_ALLOW ?? '').split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
  return allow.includes(email.toLowerCase()) || /\+(4rtest|e2e|test)/i.test(email);
};

/** A newline in the title becomes a line break in the heading (the inbox subject stays one line). */
export function layout(title: string, body: string, cta?: { label: string; href: string }, foot?: string) {
  // Gmail and other clients drop the <html dir>, so right-to-left is set on every
  // block as well (dir attribute + direction/text-align styles).
  const R = 'direction:rtl;text-align:right;';
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title.replace(/\n/g, ' '))}</title></head>
<body dir="rtl" style="margin:0;background:#FFFAF5;font-family:Arial,Helvetica,sans-serif;color:#1F2A44;${R}">
<div dir="rtl" style="${R}">
<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFAF5;padding:24px 12px;${R}"><tr><td align="center" dir="rtl">
<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;border:1px solid #EFE2D4;${R}">
<tr><td dir="rtl" align="right" style="padding:22px 26px 6px;font-size:22px;font-weight:bold;color:#1F2A44;${R}">4Rent</td></tr>
<tr><td dir="rtl" align="right" style="padding:6px 26px 4px;font-size:20px;font-weight:bold;line-height:1.4;${R}">${esc(title).replace(/\n/g, '<br>')}</td></tr>
<tr><td dir="rtl" align="right" style="padding:4px 26px 8px;font-size:16px;line-height:1.7;color:#4A3A2E;${R}">${body}</td></tr>
${cta ? `<tr><td dir="rtl" align="right" style="padding:12px 26px 22px;${R}"><a href="${cta.href}" style="display:inline-block;background:#C2501A;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:13px 26px;border-radius:12px">${esc(cta.label)}</a></td></tr>` : ''}
<tr><td dir="rtl" align="right" style="padding:14px 26px 20px;border-top:1px solid #EFE2D4;font-size:13px;line-height:1.6;color:#6B5A4E;${R}">${foot ?? 'קיבלתם את המייל כי יש לכם חשבון ב-4Rent. אפשר לשנות את ההעדפות בחשבון שלכם.'}</td></tr>
</table></td></tr></table></div></body></html>`;
}
/** A small details table (label: value) inside an email. */
export const facts = (rows: [string, string][]) =>
  `<table role="presentation" dir="rtl" cellpadding="0" cellspacing="0" style="margin:10px 0;background:#FFF4EA;border-radius:12px;width:100%;direction:rtl;text-align:right">${rows
    .map(([k, v]) => `<tr><td dir="rtl" align="right" style="padding:8px 14px;color:#6B5A4E;font-size:14px;white-space:nowrap;direction:rtl;text-align:right">${esc(k)}</td><td dir="rtl" align="right" style="padding:8px 14px;font-weight:bold;font-size:15px;direction:rtl;text-align:right">${esc(v)}</td></tr>`)
    .join('')}</table>`;
