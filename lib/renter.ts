'use client';
// The renter's record from the database (migration 21): rentals and rating as a renter, for
// owners answering a request, and the renter's own totals ("חסכת כ-₪X השנה") for the account.
import type { RenterRecord } from './badges';
import { supabase } from './items';
import { SAMPLE_RENTER, SAMPLE_RENTER_SUMMARY, sampleMe } from './sample';

/** Savings = what the owners say the items cost new minus what the renter paid, this calendar year.
 *  Only bookings whose owner gave a new price count (savedRentals of them). */
export type RenterSummary = RenterRecord & { saved: number; savedRentals: number };

type Row = { rentals: number; rating_avg: number | null; rating_count: number };
const toRecord = (r: Row): RenterRecord => ({ rentals: r.rentals, ratingAvg: r.rating_avg === null ? null : Number(r.rating_avg), ratingCount: r.rating_count });

/** Records of renters who asked to rent from me (the database shows no one else's), keyed by user id. */
export async function loadRenterRecords(ids: string[]): Promise<Map<string, RenterRecord>> {
  if (!ids.length) return new Map();
  if (sampleMe()) return new Map(ids.map(id => [id, SAMPLE_RENTER]));
  const { data } = await supabase()!.rpc('renter_records', { p_ids: ids });
  return new Map(((data ?? []) as (Row & { user_id: string })[]).map(r => [r.user_id, toRecord(r)]));
}

/** My own record as a renter, with this year's savings; null when the database is not reachable.
 *  Kept for 30 s: the personal area shows it twice (phone menu and desktop overview). */
let mine: { uid: string; at: number; p: Promise<RenterSummary | null> } | null = null;
export function loadRenterSummary(uid: string): Promise<RenterSummary | null> {
  if (!mine || mine.uid !== uid || Date.now() - mine.at > 30_000) mine = { uid, at: Date.now(), p: fetchRenterSummary() };
  return mine.p;
}

async function fetchRenterSummary(): Promise<RenterSummary | null> {
  if (sampleMe()) return SAMPLE_RENTER_SUMMARY;
  const { data } = await supabase()!.rpc('my_renter_summary');
  const r = (data as (Row & { saved_agorot: number; saved_rentals: number })[] | null)?.[0];
  if (!r) return null;
  return { ...toRecord(r), saved: Number(r.saved_agorot) / 100, savedRentals: r.saved_rentals };
}
