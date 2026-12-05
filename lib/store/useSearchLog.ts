'use client';
// Logs what visitors search for (words, category, place, how many results) once per distinct
// search per visit, two seconds after they stop typing. No user id is sent, and the database
// rounds the place to about 5 km. Feeds "מה מחפשים באזור שלך" in the owner's area.
import { useEffect, useRef } from 'react';
import type { LatLon } from '../geo';
import { logSearch } from '../insights';

export function useSearchLog(on: boolean, q: string, cat: string, at: LatLon | null, results: number) {
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const words = q.trim();
    if (!on || words.length < 2) return;
    const key = `${words}|${cat}`;
    if (seen.current.has(key)) return;
    const t = setTimeout(() => {
      seen.current.add(key);
      logSearch({ words, category: cat === 'all' ? null : cat, at, results });
    }, 2000);
    return () => clearTimeout(t);
  }, [on, q, cat, at, results]);
}
