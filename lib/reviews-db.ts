// Real reviews from the database, with the writer's first name and city and the item's name.
// Used by the item page (reviews of the item) and the profile page (reviews about a person,
// as an owner and as a renter).
import { supabase } from './items';
import type { Review } from './reviews';

type Row = { id: number; rating: number; body: string; created_at: string; reviewer_id: string; item_id: number; reviewer_is_renter: boolean };
type Reviewer = { first_name: string | null; cities: { name_he: string } | null };

export async function loadReviews(by: { itemId: number } | { aboutUser: string }): Promise<Review[]> {
  const c = supabase();
  if (!c) return [];
  let q = c.from('reviews').select('id, rating, body, created_at, reviewer_id, item_id, reviewer_is_renter');
  q = 'itemId' in by ? q.eq('item_id', by.itemId).eq('reviewer_is_renter', true) : q.eq('reviewee_id', by.aboutUser);
  const { data } = await q.order('created_at', { ascending: false }).limit(50);
  const rows = (data ?? []) as Row[];
  if (!rows.length) return [];
  const ids = [...new Set(rows.map(r => r.reviewer_id))], itemIds = [...new Set(rows.map(r => r.item_id))];
  const [{ data: ps }, { data: its }] = await Promise.all([
    c.from('profiles').select('id, first_name, cities(name_he)').in('id', ids),
    c.from('items').select('id, title').in('id', itemIds),
  ]);
  const who = new Map((ps ?? []).map(p => [p.id as string, p as unknown as Reviewer]));
  const title = new Map((its ?? []).map(i => [i.id as number, i.title as string]));
  return rows.map(r => ({
    id: String(r.id), author: who.get(r.reviewer_id)?.first_name ?? (r.reviewer_is_renter ? 'שוכר/ת' : 'משכיר/ה'),
    authorCity: who.get(r.reviewer_id)?.cities?.name_he ?? '', rating: r.rating, body: r.body, date: r.created_at,
    itemId: r.item_id, itemTitle: title.get(r.item_id) ?? '', aboutRenter: !r.reviewer_is_renter,
  }));
}

/** How many ratings a person has given (as owner and as renter) and their average; null under 5, so one harsh rating never labels anyone. */
export const GIVEN_MIN = 5;
export async function loadGivenRatings(userId: string): Promise<{ n: number; avg: number } | null> {
  const c = supabase();
  if (!c) return null;
  const { data } = await c.from('reviews').select('rating').eq('reviewer_id', userId).limit(1000);
  const list = (data ?? []) as { rating: number }[];
  if (list.length < GIVEN_MIN) return null;
  return { n: list.length, avg: list.reduce((a, r) => a + r.rating, 0) / list.length };
}
