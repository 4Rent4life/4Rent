'use client';
// The renters' records (rentals and rating on the site) for the owner's side of a list of
// bookings, so the owner sees who is asking before answering. Loads once per set of renters.
import { useEffect, useState } from 'react';
import type { RenterRecord } from '@/lib/badges';
import type { BookingRow } from '@/lib/booking';
import { loadRenterRecords } from '@/lib/renter';

export function useRenterRecords(rows: BookingRow[]): Map<string, RenterRecord> {
  const ids = [...new Set(rows.filter(r => r.role === 'owner').map(r => r.other_id))].sort();
  const key = ids.join(',');
  const [records, setRecords] = useState<Map<string, RenterRecord>>(new Map());
  useEffect(() => {
    if (!key) return;
    let live = true;
    loadRenterRecords(key.split(',')).then(m => { if (live) setRecords(m); }, () => {});
    return () => { live = false; };
  }, [key]);
  return records;
}
