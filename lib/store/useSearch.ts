'use client';
// The home page search: what the visitor chose (category, words, place, dates, extra
// filters) and the resulting lists. The matching rules themselves are in lib/search.ts.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Item } from '../data';
import { km, type LatLon } from '../geo';
import { freeOnDates } from '../items';
import { useSearchLog } from './useSearchLog';
import { guessCategories, moreCount, NO_MORE, orderResults, passesFilters, relatedResults, type MoreFilters, type SearchState } from '../search';

export type DateRange = { start: Date | null; end: Date | null };

export function useSearch(items: Item[], source: 'supabase' | 'demo', me: LatLon | null) {
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');     // '' | 'r:<id>' | 'c:<locality>'
  const [near, setNear] = useState<LatLon | null>(null);   // the chosen locality's position
  const [dates, setDates] = useState<DateRange>({ start: null, end: null });
  const [view, setView] = useState<'list' | 'map'>('list');
  const [freeIds, setFreeIds] = useState<Set<number> | null>(null);   // items free on the chosen dates
  const [weekendFree, setWeekendFree] = useState<Set<number> | null>(null);   // items free this coming weekend (card badge)
  const [more, setMore] = useState<MoreFilters>(NO_MORE);

  // which items are free on the chosen dates
  useEffect(() => {
    if (!dates.start) { setFreeIds(null); return; }
    let cancelled = false;
    freeOnDates(items, source, dates.start, dates.end ?? dates.start).then(ids => { if (!cancelled) setFreeIds(ids); });
    return () => { cancelled = true; };
  }, [items, source, dates.start, dates.end]);

  // which items are free on the coming Friday–Saturday (for "פנוי בסופ״ש הקרוב" on cards)
  useEffect(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const fri = new Date(t); fri.setDate(t.getDate() + ((5 - t.getDay() + 7) % 7) - (t.getDay() === 6 ? 1 : 0));
    const sat = new Date(fri); sat.setDate(fri.getDate() + 1);
    let cancelled = false;
    freeOnDates(items, source, fri < t ? t : fri, sat).then(ids => { if (!cancelled) setWeekendFree(ids); });
    return () => { cancelled = true; };
  }, [items, source]);

  // distances are measured from the chosen locality, else from the device
  const origin = near ?? me;
  const distTo = useCallback((it: Item) => (origin ? km(origin, [it.lat, it.lon]) : null), [origin]);

  const filtersActive = cat !== 'all' || q.trim() !== '' || region !== '' || !!dates.start || moreCount(more) > 0;
  const state = useMemo<SearchState>(
    () => ({ cat, q, region, near, origin, datesChosen: !!dates.start, freeIds, more }),
    [cat, q, region, near, origin, dates.start, freeIds, more],
  );
  // the results, in the chosen order
  const pool = useMemo(() => orderResults(items.filter(it => passesFilters(it, state)), more.sort, q, origin), [items, state, more.sort, q, origin]);
  // "פריטים נוספים שיכולים להתאים": the guessed categories, same place/dates/price, best first
  const relatedCats = useMemo(() => (q.trim() && cat === 'all' ? guessCategories(q, items) : []), [q, cat, items]);
  const related = useMemo(() => relatedResults(items, pool, state, relatedCats), [items, pool, state, relatedCats]);
  // what was searched, for owners' "מה מחפשים באזור שלך"
  useSearchLog(source === 'supabase', q, cat, origin, pool.length);

  const setPlace = useCallback((p: { value: string; near: LatLon | null }) => { setRegion(p.value); setNear(p.near); }, []);
  const clearFilters = useCallback(() => {
    setCat('all'); setQ(''); setRegion(''); setNear(null); setDates({ start: null, end: null }); setView('list'); setMore(NO_MORE);
  }, []);

  return {
    cat, setCat, q, setQ, region, setRegion, near, setPlace, dates, setDates, view, setView,
    freeIds, setFreeIds, weekendFree, more, setMore, origin, distTo,
    filtersActive, pool, related, relatedCats, clearFilters,
  };
}
