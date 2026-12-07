'use client';
// "חיפושים אחרונים": the last searches of this person, kept in this browser only (per account;
// visitors who are not signed in share one "guest" list). Shown under an empty search box.
import { useCallback, useEffect, useState } from 'react';
import { read, write } from './storage';

const MAX = 3;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function useRecentSearches(uid: string | null) {
  const key = `recent:${uid ?? 'guest'}`;
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent(read<string[]>(key, []).slice(0, MAX)), [key]);
  const save = useCallback((next: string[]) => { setRecent(next); write(key, next); }, [key]);

  const addRecent = useCallback((q: string) => {
    const t = q.trim();
    if (t.length < 2) return;
    save([t, ...read<string[]>(key, []).filter(x => !same(x, t))].slice(0, MAX));
  }, [key, save]);
  const removeRecent = useCallback((q: string) => save(read<string[]>(key, []).filter(x => !same(x, q))), [key, save]);
  const clearRecent = useCallback(() => save([]), [save]);

  return { recent, addRecent, removeRecent, clearRecent };
}
