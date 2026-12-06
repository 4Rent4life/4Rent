'use client';
// Route /bookings/[id]/pickup ("מסירה והחזרה"): loads the booking, both sides' reports and
// files, and keeps them live (booking changes in real time, the other side's files every few
// seconds while the page is visible). The page itself is HandoverView.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { BookingRow } from '@/lib/booking';
import { loadPaymentMarks, myBookings, watchBooking } from '@/lib/bookings-client';
import { errorText } from '@/lib/errors';
import { loadReports } from '@/lib/handover';
import { loadHandoverMedia } from '@/lib/handover-media';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { HandoverView, type HandoverData } from './HandoverView';

export function HandoverPage({ id }: { id: number }) {
  const s = useStore();
  const uid = s.user?.id;
  const [b, setB] = useState<BookingRow | null | undefined>(undefined);
  const [data, setData] = useState<HandoverData>({ reports: [], media: { pickup: [], return: [] }, marks: null });
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [[row], reports, pickup, back, marks] = await Promise.all([
        myBookings(id), loadReports(id), loadHandoverMedia(id, 'pickup'), loadHandoverMedia(id, 'return'), loadPaymentMarks(id)]);
      setB(row ?? null); setData({ reports, media: { pickup, return: back }, marks }); setErr('');
    } catch (e) { setErr(errorText(e, 'משהו השתבש')); setB(cur => (cur === undefined ? null : cur)); }
  }, [id]);

  useEffect(() => {
    if (!uid) return;
    load();
    const stop = watchBooking(id, { message: () => {}, booking: load });
    const t = setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine) load(); }, 10e3);
    return () => { stop(); clearInterval(t); };
  }, [uid, id, load]);

  // while the saved sign-in is still being read, show the loading shape, not "please sign in"
  if (!s.user && !s.authReady) return <main id="main" className="wrap hd-page" aria-busy="true"><div className="hd-wiz sk" style={{ height: 320 }} /></main>;
  if (!s.user) return (
    <main id="main" className="wrap bk-page"><div className="bk-empty">
      <span className="bk-empty-ic"><Icon name="lock" /></span><h1>מסירה והחזרה</h1>
      <p>התחברו כדי לתעד את הפריט.</p>
      <button type="button" className="btn-primary" onClick={() => s.open('auth', 'in')}>התחברות</button>
    </div></main>
  );
  if (b === undefined) return <main id="main" className="wrap hd-page" aria-busy="true" aria-label="טוען"><div className="hd-wiz sk" style={{ height: 320 }} /></main>;
  if (b === null) return (
    <main id="main" className="wrap bk-page"><div className="bk-empty">
      <span className="bk-empty-ic"><Icon name="help" /></span><h1>ההזמנה לא נמצאה</h1>
      {err && <p>{err}</p>}
      <Link href="/account/bookings" className="btn-primary">להזמנות שלי</Link>
    </div></main>
  );
  return <HandoverView b={b} data={data} uid={uid!} err={err} load={load} />;
}
