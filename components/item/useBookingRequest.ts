'use client';
// The item page's booking state: chosen dates, the days already taken, the price breakdown
// for those dates, and "שליחת בקשת הזמנה" (asks to sign in first, then opens RequestDialog).
import { useCallback, useEffect, useRef, useState } from 'react';
import { UNIT_LABEL, type Item } from '@/lib/data';
import { isFree, supabase } from '@/lib/items';
import { bookingPrice, FEE, feeRate, ils, renterPrice, split } from '@/lib/money';
import { isDemoItem } from '@/lib/photos';
import { useStore, type DateRange } from '@/lib/store';
import { rangeDays } from '@/components/ui/DatePicker';
import { useAgain } from './useAgain';
import { useIdentity } from '@/components/identity/useIdentity';
import { isoDay as iso } from '@/lib/booking';

/** The [from, to) date pairs of the item's live bookings, from the database. */
const busyRanges = (id: number) =>
  supabase()!.rpc('item_busy_ranges', { p_item_id: id })
    .then(({ data }) => data ? (data as { during: string }[]).map(r => r.during.slice(1, -1).split(',') as [string, string]) : null);

export function useBookingRequest(it: Item) {
  const s = useStore();
  const [dates, setDates] = useState<DateRange>(s.dates);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [asking, setAsking] = useState(false);
  const [busyDays, setBusyDays] = useState<Set<string>>(new Set());
  const [busyReady, setBusyReady] = useState(false);   // the taken days are known
  const bookRef = useRef<HTMLDivElement>(null);
  const [bookSeen, setBookSeen] = useState(false);
  const demo = isDemoItem(it);
  // the third rental from the same owner (3rd, 6th...) has lower fees
  const [rate, setRate] = useState(FEE);
  useEffect(() => {
    setRate(FEE);
    if (!s.user || demo || !it.ownerId || it.ownerId === s.user.id) return;
    supabase()?.rpc('renter_loyalty', { p_owner: it.ownerId }).then(({ data }) => { if (typeof data === 'number') setRate(feeRate(data)); }, () => {});
  }, [s.user, demo, it.ownerId]);

  // taken days, for the calendar (dates only, never who booked)
  useEffect(() => {
    const days = new Set<string>();
    if (s.source !== 'supabase') {
      if (it.busy) for (let i = it.busy[0]; i <= it.busy[1]; i++) { const d = new Date(); d.setDate(d.getDate() + i); days.add(iso(d)); }
      setBusyDays(days); setBusyReady(true); return;
    }
    let cancelled = false;
    busyRanges(it.id).then(ranges => {
      if (cancelled || !ranges) return;
      for (const [a, b] of ranges) for (let d = new Date(`${a}T12:00:00`); iso(d) < b; d.setDate(d.getDate() + 1)) days.add(iso(d));
      setBusyDays(new Set(days)); setBusyReady(true);
    });
    return () => { cancelled = true; };
  }, [it, s.source]);

  // is the item taken on the chosen dates?
  useEffect(() => {
    if (!dates.start) { setBusy(false); return; }
    const end = dates.end ?? dates.start;
    if (s.source !== 'supabase') { setBusy(!isFree(it, dates.start, end)); return; }
    let cancelled = false;
    busyRanges(it.id).then(ranges => {
      if (cancelled || !ranges) return;
      const from = iso(dates.start!), to = iso(new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1));
      setBusy(ranges.some(([a, b]) => a < to && from < b));
    });
    return () => { cancelled = true; };
  }, [it, dates, s.source]);

  // phones: hide the bottom price bar while the booking box itself is on screen
  useEffect(() => {
    const el = bookRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => setBookSeen(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const days = rangeDays(dates);
  // fees come from the owner's price; renters see totals with their 7.5% already inside
  const fees = split(bookingPrice(it, days), rate);
  // cards show the price rounded up to whole shekels; here the exact amount the renter pays
  const weeks = it.unit === 'day' && it.ownerWeekPrice && days >= 7 ? Math.floor(days / 7) : 0;
  const basis = rate < FEE ? 'מחיר ההשכרה, עם הטבת השכרה שלישית' : weeks
    ? `${weeks === 1 ? 'שבוע' : `${weeks} שבועות`}${days % 7 ? ` + ${days % 7 === 1 ? 'יום' : `${days % 7} ימים`}` : ''} (מחיר שבועי)`
    : it.unit === 'day' && days > 1 ? `${ils(renterPrice(it.ownerPrice))} × ${days} ימים` : `מחיר ההשכרה (${UNIT_LABEL[it.unit]})`;
  const shownErr = err || (busy ? 'הפריט תפוס בחלק מהתאריכים האלה. בחרו תאריכים אחרים.' : '');

  // the chosen dates are kept for this item while the tab is open (e.g. after a look at the owner's profile)
  const key = `4rent:dates:${it.id}`;
  useEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(key) || 'null') as [string, string | null] | null;
      if (!v) return;
      const start = new Date(`${v[0]}T12:00:00`), end = v[1] ? new Date(`${v[1]}T12:00:00`) : null;
      if (iso(start) >= iso(new Date())) setDates({ start, end });
    } catch { /* no saved dates */ }
  }, [key]);
  const pickDates = (v: DateRange) => {
    setDates(v); setErr('');
    try { if (v.start) sessionStorage.setItem(key, JSON.stringify([iso(v.start), v.end ? iso(v.end) : null])); else sessionStorage.removeItem(key); } catch { /* storage unavailable */ }
  };
  const send = () => {
    if (!dates.start && !s.user) { s.requireLogin(() => {}, 'כדי לשלוח בקשת הזמנה צריך להתחבר קודם.'); return; }   // signing in comes first, the dates after
    if (!dates.start) { setErr('בחרו תאריכי השכרה כדי לשלוח בקשה'); document.querySelector<HTMLElement>('.book .date-trigger')?.focus(); return; }
    if (busy) return;
    s.requireLogin(() => {
      if (demo) { s.toast('פריט לדוגמה: אי אפשר להזמין אותו', 'err'); return; }
      setAsking(true);
    }, 'כדי לשלוח בקשת הזמנה צריך להתחבר קודם.');
  };
  // "להזמין שוב" (useAgain): the dates are already picked and free, go straight to the request
  const { requireLogin } = s;
  const askAgain = useCallback(() => requireLogin(() => setAsking(true), 'כדי להזמין שוב צריך להתחבר קודם.'), [requireLogin]);
  const again = useAgain(busyDays, busyReady, setDates, askAgain);
  // the line under the price that says a one-time ID check comes before the first rental:
  // shown to visitors who are signed out, and to signed-in users once the database says they still need it
  const idn = useIdentity(!!s.user && s.authReady);
  const needsId = s.authReady && (!s.user || idn?.required === true);
  return { needsId, dates, pickDates, busyDays, fees, rate, basis, shownErr, send, asking, again, closeRequest: () => setAsking(false), bookRef, bookSeen };
}

export type BookingRequest = ReturnType<typeof useBookingRequest>;
