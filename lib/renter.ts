'use client';
// The renter's record from the database (renter_records, migration 21): rentals and rating as a
// renter. Owners see it on requests sent to them; the renter sees their own in the personal area.
import type { RenterRecord } from './badges';
import { supabase } from './items';
import { SAMPLE_RENTER, sampleMe } from './sample';

type Row = { user_id: string; rentals: number; rating_avg: number | null; rating_count: number };
const toRecord = (r: Row): RenterRecord => ({ rentals: r.rentals, ratingAvg: r.rating_avg === null ? null : Number(r.rating_avg), ratingCount: r.rating_count });

/** Records of these users, keyed by user id. The database answers only for me and for renters
 *  who asked to rent from me. */
export async function loadRenterRecords(ids: string[]): Promise<Map<string, RenterRecord>> {
  if (!ids.length) return new Map();
  if (sampleMe()) return new Map(ids.map(id => [id, SAMPLE_RENTER]));
  const { data } = await supabase()!.rpc('renter_records', { p_ids: ids });
  return new Map(((data ?? []) as Row[]).map(r => [r.user_id, toRecord(r)]));
}

/** My own record as a renter. Kept for 30 s: the personal area shows it twice (phone menu and
 *  desktop overview). Null when there is none or the database is not reachable. */
let mine: { uid: string; at: number; p: Promise<RenterRecord | null> } | null = null;
export function loadMyRecord(uid: string): Promise<RenterRecord | null> {
  if (!mine || mine.uid !== uid || Date.now() - mine.at > 30_000) {
    mine = { uid, at: Date.now(), p: loadRenterRecords([uid]).then(m => m.get(uid) ?? null) };
  }
  return mine.p;
}
