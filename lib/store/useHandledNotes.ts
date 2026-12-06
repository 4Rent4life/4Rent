'use client';
// Which "waiting for you" notifications are done, so the bell shows them white instead of warm:
// the ones the person opened (remembered in this browser per account), and the ones whose
// booking moved on (a request that was answered, an approval that was already paid).
import { useCallback, useEffect, useState } from 'react';
import type { Note } from '../bookings-client';
import type { BookingRow } from '../booking';
import { read, write } from './storage';

export function useHandledNotes(uid: string | null, bookings: BookingRow[] | null) {
  const key = `notesOpened:${uid ?? 'guest'}`;
  const [opened, setOpened] = useState<number[]>([]);
  useEffect(() => setOpened(read<number[]>(key, [])), [key]);

  const markOpened = useCallback((id: number) => {
    const next = [id, ...read<number[]>(key, []).filter(x => x !== id)].slice(0, 200);
    setOpened(next); write(key, next);
  }, [key]);

  const isHandled = useCallback((n: Note) => {
    if (opened.includes(n.id)) return true;
    const b = bookings?.find(x => n.link === `/bookings/${x.id}`);
    if (!b) return false;
    if (n.event === 'booking_request') return b.status !== 'requested';
    if (/אפשר לשריין/.test(n.body)) return b.status !== 'approved';
    return false;
  }, [opened, bookings]);

  return { isHandled, markOpened };
}
