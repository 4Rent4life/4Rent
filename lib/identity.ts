'use client';
// Identity verification (Didit), browser side. Each user verifies once, before their first
// rental: the renter before sending a request, the owner before approving one. The database
// decides whether it is needed (my_identity(), off until identity_gate.enforce is on) and
// blocks the booking otherwise; the edge function didit-create-session starts a check.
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

/** Start a check and send the visitor to Didit; they come back to /verify/done?next=<next>.
 *  Returns the status instead when there is nothing to start (already approved, or with staff). */
export async function startIdentityCheck(next: string): Promise<IdentityStatus | void> {
  const c = supabase();
  if (!c) throw new Error('האימות לא זמין כרגע. נסו שוב מאוחר יותר.');
  const { data, error } = await c.functions.invoke('didit-create-session', { body: { next } });
  if (error || !data) throw new Error('לא הצלחנו לפתוח את האימות. בדקו את החיבור ונסו שוב.');
  const r = data as { verified?: boolean; status?: IdentityStatus; url?: string };
  if (r.verified) return 'approved';
  if (r.url) { window.location.assign(r.url); return; }
  return r.status ?? 'pending';
}
