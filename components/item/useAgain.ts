'use client';
// "להזמין שוב" in one tap: a finished rental links to /item/<id>?again=<days>. Once the taken
// days are known, this picks the first free run of the same length from tomorrow and opens
// the request straight away (signing in first if needed).
import { useEffect, useRef, useState } from 'react';
import type { DateRange } from '@/lib/store';
import { isoDay as iso } from '@/lib/booking';

/** The first day from tomorrow (up to ~4 months ahead) that starts n free days in a row. */
export function firstFreeRun(busy: Set<string>, n: number, from = new Date()): Date | null {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
  for (let i = 0; i < 120; i++, d.setDate(d.getDate() + 1)) {
    let ok = true;
    for (let k = 0; k < n && ok; k++) ok = !busy.has(iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + k)));
    if (ok) return new Date(d);
  }
  return null;
}

export function useAgain(busyDays: Set<string>, busyReady: boolean, setDates: (v: DateRange) => void, ask: () => void) {
  const [again, setAgain] = useState(false);
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !busyReady) return;
    const url = new URL(location.href);
    const n = Math.min(Math.max(Math.round(Number(url.searchParams.get('again'))) || 0, 0), 30);
    if (!n) return;
    done.current = true;
    url.searchParams.delete('again');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    const start = firstFreeRun(busyDays, n);
    if (!start) return;
    setDates({ start, end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + n - 1) });
    setAgain(true);
    ask();
  }, [busyReady, busyDays, setDates, ask]);
  return again;
}
