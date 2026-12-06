'use client';
// The reviews shown on an item page: renters' real reviews from the database, or the
// generated sample reviews for demo items (lib/reviews.ts).
import { useEffect, useState } from 'react';
import type { Item } from '@/lib/data';
import { isDemoItem } from '@/lib/photos';
import { itemReviews, type Review } from '@/lib/reviews';
import { loadReviews } from '@/lib/reviews-db';
import { useStore } from '@/lib/store';

export function useItemReviews(it: Item): Review[] {
  const { source } = useStore();
  const demo = isDemoItem(it);
  const [real, setReal] = useState<Review[] | null>(null);
  useEffect(() => {
    if (demo || source !== 'supabase') return;
    loadReviews({ itemId: it.id }).then(setReal, () => setReal([]));
  }, [it.id, demo, source]);
  return demo ? itemReviews(it) : real ?? [];
}
