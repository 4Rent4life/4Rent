// Server-only helpers for the API routes. The service role key never reaches the browser
// (no NEXT_PUBLIC_ prefix), and `server-only` makes the build fail if a client file imports this.
import 'server-only';
import { createClient } from '@supabase/supabase-js';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** Full access. Use only for the narrow lookups below. */
export function admin() {
  if (!URL || !SERVICE) return null;
  return createClient(URL, SERVICE, opts);
}
/** A fresh public client per request (holds one user's session in memory only). */
export function anon() {
  if (!URL || !ANON) return null;
  return createClient(URL, ANON, opts);
}

/** The verified email that belongs to a username, or null. */
export async function emailForUsername(username: string): Promise<string | null> {
  const a = admin();
  if (!a) throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing');
  const { data, error } = await a.rpc('email_for_username', { p_username: username });
  if (error) throw error;
  return (data as string | null) ?? null;
}

// Rate limit shared by every server instance: the count lives in the database (rate_hit,
// migration 26). If the database cannot be reached it falls back to a count in this instance's
// memory, so a database hiccup never blocks sign-in and the limit still slows guessing down.
const hits = new Map<string, { n: number; until: number }>();
function limitedHere(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.until < now) { hits.set(key, { n: 1, until: now + windowMs }); return false; }
  h.n += 1;
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  return h.n > max;
}

/** true = too many tries for this key inside the window. */
export async function limited(key: string, max: number, windowMs: number): Promise<boolean> {
  const a = admin();
  if (a) {
    const { data, error } = await a.rpc('rate_hit', { p_key: key, p_max: max, p_window_seconds: Math.ceil(windowMs / 1000) });
    if (!error && typeof data === 'boolean') return data;
  }
  return limitedHere(key, max, windowMs);
}

export const clientIp = (req: Request) =>
  req.headers.get('x-nf-client-connection-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
