'use client';
// Owner insights from the database (migration 20): searches near the owner, each item's
// money and interest, the badge numbers. Also logs the visitor's searches (no user id).
import type { BadgeStats } from './badges';
import type { DemandRow } from './demand';
import { supabase } from './items';
import { SAMPLE_DEMAND, SAMPLE_ITEM_STATS, SAMPLE_SUMMARY, sampleMe } from './sample';

export type ItemStats = {
  item_id: number; rentals: number; earned_agorot: number; upcoming_agorot: number;
  views: number; views_week: number; favorites: number; requests_30d: number;
};
export type OwnerSummary = BadgeStats & { answered: number; repeatRenters: number; earned: number };

/** What people searched near my items in the last 7 days (words searched at least twice). */
export async function loadDemand(): Promise<DemandRow[]> {
  if (sampleMe()) return SAMPLE_DEMAND;
  const { data } = await supabase()!.rpc('owner_demand', { p_days: 7 });
  return (data ?? []) as DemandRow[];
}

/** Money and interest per item, keyed by item id. */
export async function loadItemStats(): Promise<Map<number, ItemStats>> {
  const rows = sampleMe() ? SAMPLE_ITEM_STATS : ((await supabase()!.rpc('owner_item_stats')).data ?? []) as ItemStats[];
  return new Map(rows.map(r => [r.item_id, { ...r, earned_agorot: Number(r.earned_agorot), upcoming_agorot: Number(r.upcoming_agorot) }]));
}

/** My totals for the badges; null when the database is not reachable. */
export async function loadOwnerSummary(): Promise<OwnerSummary | null> {
  if (sampleMe()) return SAMPLE_SUMMARY;
  const { data } = await supabase()!.rpc('owner_summary');
  const r = (data as { rentals: number; rating_avg: number | null; rating_count: number; response_min: number | null; answered: number; repeat_renters: number; earned_agorot: number }[] | null)?.[0];
  if (!r) return null;
  return { rentals: r.rentals, ratingAvg: r.rating_avg === null ? null : Number(r.rating_avg), ratingCount: r.rating_count,
    responseMin: r.response_min, answered: r.answered, repeatRenters: r.repeat_renters, earned: Number(r.earned_agorot) / 100 };
}

/** One search, for "what people near you look for". Rounded to ~5 km in the database. */
export function logSearch(s: { words: string; category: string | null; at: [number, number] | null; results: number }) {
  const c = supabase();
  if (!c || sampleMe()) return;
  c.rpc('log_search', { p_words: s.words, p_category: s.category, p_lat: s.at?.[0] ?? null, p_lon: s.at?.[1] ?? null, p_results: s.results })
    .then(() => {}, () => {});
}
