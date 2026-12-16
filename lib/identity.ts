'use client';
// Identity verification (Didit), browser side. Each user verifies once, before their first
// rental: the renter before sending a request, the owner before approving one. The database
// decides whether it is needed (my_identity(), off until identity_gate.enforce is on) and
// blocks the booking otherwise; the edge function didit-create-session starts a check, which
// runs inside our page (components/identity/DiditFrame.tsx), with Didit's own page as fallback.
import { supabase } from './items';

export type IdentityStatus = 'unverified' | 'pending' | 'in_review' | 'approved' | 'declined';
export type Identity = { status: IdentityStatus; required: boolean };

/** The database's refusal when a check is missing (require_identity in migration 31). */
export const isIdentityError = (msg: string) => msg.includes('לאמת זהות');

/** Where the signed-in user stands. null = not signed in or no answer (the database still checks). */
export async function loadIdentity(): Promise<Identity | null> {
  const c = supabase();
  if (!c) return null;
  const { data, error } = await c.rpc('my_identity');
  return error || !data ? null : data as Identity;
}

/** Ask the server for a check. Returns { url } to show (in the page, DiditFrame), or the status
 *  when there is nothing to start (already approved, or with staff). */
export async function createIdentityCheck(next: string): Promise<{ url: string } | { status: IdentityStatus }> {
  const c = supabase();
  if (!c) throw new Error('האימות לא זמין כרגע. נסו שוב מאוחר יותר.');
  const { data, error } = await c.functions.invoke('didit-create-session', { body: { next } });
  if (error || !data) throw new Error('לא הצלחנו לפתוח את האימות. בדקו את החיבור ונסו שוב.');
  const r = data as { verified?: boolean; status?: IdentityStatus; url?: string };
  if (r.verified) return { status: 'approved' };
  if (r.url) return { url: r.url };
  return { status: r.status ?? 'pending' };
}

/** Start a check on Didit's own page; they come back to /verify/done?next=<next>. The fallback when
 *  the check can't run inside our page (no camera in a frame, or the frame didn't load). */
export async function startIdentityCheck(next: string): Promise<IdentityStatus | void> {
  const r = await createIdentityCheck(next);
  if ('url' in r) { window.location.assign(r.url); return; }
  return r.status;
}

/** After Didit says it's done, its result reaches the database by webhook a moment later:
 *  ask often for a short while. Returns the last status seen ('pending' if none came in time). */
export async function waitForIdentity(ms = 20000, every = 700): Promise<IdentityStatus> {
  const until = Date.now() + ms;
  for (;;) {
    const r = await loadIdentity().catch(() => null);
    const st = r?.status ?? 'pending';
    if (st !== 'pending' && st !== 'unverified') return st;
    if (Date.now() >= until) return st;
    await new Promise(res => setTimeout(res, every));
  }
}
