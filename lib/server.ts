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

// Simple fixed-window rate limit. Per server instance only (serverless instances
// don't share memory), so it slows guessing down; Supabase Auth has its own limits on top.
const hits = new Map<string, { n: number; until: number }>();
export function limited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.until < now) { hits.set(key, { n: 1, until: now + windowMs }); return false; }
  h.n += 1;
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  return h.n > max;
}

export const clientIp = (req: Request) =>
  req.headers.get('x-nf-client-connection-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
