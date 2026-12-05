'use client';
// The reviews shown on an item page: renters' real reviews from the database, or the
// generated sample reviews for demo items (lib/reviews.ts).
import { useEffect, useState } from 'react';
import type { Item } from '@/lib/data';
import { supabase } from '@/lib/items';
import { isDemoItem } from '@/lib/photos';
import { itemReviews, type Review } from '@/lib/reviews';
import { useStore } from '@/lib/store';

type Row = { id: number; rating: number; body: string; created_at: string; reviewer_id: string };
type Reviewer = { first_name: string | null; cities: { name_he: string } | null };

export function useItemReviews(it: Item): Review[] {
  const { source } = useStore();
  const demo = isDemoItem(it);
  const [real, setReal] = useState<Review[] | null>(null);

  useEffect(() => {
    if (demo || source !== 'supabase') return;
    const c = supabase()!;
    c.from('reviews').select('id, rating, body, created_at, reviewer_id').eq('item_id', it.id).eq('reviewer_is_renter', true)
      .order('created_at', { ascending: false }).limit(50)
      .then(async ({ data }) => {
        const rows = (data ?? []) as Row[];
        const ids = [...new Set(rows.map(r => r.reviewer_id))];
        const { data: ps } = ids.length ? await c.from('profiles').select('id, first_name, cities(name_he)').in('id', ids) : { data: [] };
        const who = new Map((ps ?? []).map(p => [p.id as string, p as unknown as Reviewer]));
        setReal(rows.map(r => ({ id: String(r.id), author: who.get(r.reviewer_id)?.first_name ?? 'שוכר/ת', authorCity: who.get(r.reviewer_id)?.cities?.name_he ?? '', rating: r.rating, body: r.body, date: r.created_at, itemId: it.id, itemTitle: it.title, aboutRenter: false })));
      });
  }, [it.id, it.title, demo, source]);

  return demo ? itemReviews(it) : real ?? [];
}
