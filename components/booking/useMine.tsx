'use client';
// My bookings and my items, loaded once by the account area and shared with every
// section through MineCtx (useMineCtx).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { type BookingRow } from '@/lib/booking';
import { myBookings, myItems, watchMine, type MyItem } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { errorText } from '@/lib/errors';

/** My bookings (both sides) and the items I published, kept live. */
export function useMine() {
  const s = useStore();
  const uid = s.user?.id;
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [items, setItems] = useState<MyItem[] | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try {
      const [b, i] = await Promise.all([myBookings(), uid ? myItems(uid) : Promise.resolve([])]);
      setRows(b); setItems(i); setErr('');
    } catch (e) { setErr(errorText(e, 'משהו השתבש')); }
  }, [uid]);
  useEffect(() => {
    if (!uid) return;
    load();
    return watchMine(uid, load);
  }, [uid, load]);
  const mine = useMemo(() => ({
    owner: (rows ?? []).filter(r => r.role === 'owner'),
    renter: (rows ?? []).filter(r => r.role === 'renter'),
  }), [rows]);
  return { rows, items, err, load, mine };
}

type Mine = ReturnType<typeof useMine>;

/** The personal area loads the lists once (AccountShell) and every section reads them from here. */
export const MineCtx = createContext<Mine | null>(null);

export const useMineCtx = () => {
  const v = useContext(MineCtx);
  if (!v) throw new Error('useMineCtx must be used inside AccountShell');
  return v;
};
