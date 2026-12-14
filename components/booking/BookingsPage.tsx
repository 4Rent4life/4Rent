'use client';
// My bookings (/account/bookings): requests to me and my rentals, with tabs by status.
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { didNotHappen, isUpcoming, tookPlace, type BookingRow } from '@/lib/booking';
import { setBookingStatus } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { ConfirmDialog, type Confirm } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';
import type { RenterRecord } from '@/lib/badges';
import { useMineCtx } from './useMine';
import { useRenterRecords } from './useRenterRecords';
import { BookingCard, clashCount } from './BookingCard';
import { ApproveDialog } from './ApproveDialog';
import { isIdentityError } from '@/lib/identity';

type Tab = 'upcoming' | 'past';

const TABS: Tab[] = ['upcoming', 'past'];

const TAB_LABEL: Record<Tab, string> = { upcoming: 'השכרות קיימות', past: 'השכרות קודמות' };

/** Requests to me and my rentals. */
export function BookingsPage() {
  const s = useStore();
  const { rows, err, load, mine } = useMineCtx();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [acting, setActing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<Confirm | null>(null);
  const [approving, setApproving] = useState<BookingRow | null>(null);   // the rental terms first

  const pending = mine.owner.filter(r => r.status === 'requested').length;

  const answer = async (r: BookingRow, to: 'approved' | 'declined', sure = false) => {
    if (to === 'approved' && !sure) { setApproving(r); return; }
    if (to === 'declined' && !sure) {
      setConfirming({ title: 'הפריט לא פנוי בתאריכים האלה?', danger: true, ok: 'כן, לדחות', cancel: 'חזרה',
        text: `נשלח ל${r.other_first_name ?? 'השוכר'} הודעה שהפריט לא פנוי. הוא/היא לא חויב/ה בכלום.`, run: () => answer(r, to, true) });
      return;
    }
    setActing(r.id);
    try {
      await setBookingStatus(r.id, to);
      s.toast(to === 'approved' ? 'אישרת. הצ׳אט ביניכם פתוח' : 'הבקשה נדחתה');
      setApproving(null); await load(); s.refreshInbox();
    } catch (e) {
      const m = errorText(e);
      if (isIdentityError(m)) setApproving(null);   // the "צריך לאמת זהות" popup opens instead
      s.toast(m, 'err');
    }
    finally { setActing(null); }
  };

  const byStart = (a: BookingRow, b: BookingRow) => a.first_day.localeCompare(b.first_day);
  const byEndDesc = (a: BookingRow, b: BookingRow) => b.last_day.localeCompare(a.last_day);
  const all = rows ?? [];
  const toMe = all.filter(r => r.role === 'owner' && isUpcoming(r)).sort(byStart);
  const records = useRenterRecords(toMe);
  const fromMe = all.filter(r => r.role === 'renter' && isUpcoming(r)).sort(byStart);
  const done = all.filter(tookPlace).sort(byEndDesc);
  const gone = all.filter(didNotHappen).sort(byEndDesc);
  const upcomingBadge = pending + [...toMe, ...fromMe].reduce((a, r) => a + (r.status === 'requested' ? 0 : r.unread), 0);
  const step = (dir: 1 | -1) => setTab(t => TABS[(TABS.indexOf(t) + dir + TABS.length) % TABS.length]);

  const loading = !err && !rows && (
    <ul className="bk-list" aria-busy="true" aria-label="טוען">
      {[0, 1, 2].map(i => <li key={i} className="bk-row sk-row"><span className="sk bk-thumb" /><span className="sk sk-line" /></li>)}
    </ul>
  );
  const failed = err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>;

  return (
    <>
      <div className="bk-head">
        <h1>ההשכרות שלי</h1>
        <div className="bk-tabs" role="tablist" aria-label="סוג ההשכרות"
          onKeyDown={e => { if (e.key === 'ArrowLeft') step(1); if (e.key === 'ArrowRight') step(-1); }}>
          {TABS.map(t => {
            const badge = t === 'upcoming' ? upcomingBadge : 0;
            return (
              <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls="bk-panel" aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}>
                {TAB_LABEL[t]}
                {badge > 0 && <span className="pill-count">{badge}<span className="sr-only"> חדשים</span></span>}
              </button>
            );
          })}
        </div>
      </div>

      <section id="bk-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="bk-panel">
        {failed}{loading}
        {rows && tab === 'upcoming' && (
          <>
            <BkList title="מושכר ממני" rows={toMe} acting={acting} onAnswer={answer} records={records}
              empty={<>כשמישהו יבקש לשכור פריט שלך, הבקשה תופיע כאן ויישלח מייל. <button type="button" className="link-btn" onClick={() => s.open('publish', true)}>לפרסום פריט</button></>} />
            <BkList title="בקשות שהגשתי" rows={fromMe}
              empty={<>מוצאים פריט, בוחרים תאריכים ושולחים בקשה. התשובה תגיע לכאן. <Link href="/#items" className="link-btn">לחיפוש פריטים</Link></>} />
          </>
        )}
        {rows && tab === 'past' && (
          <>
            <BkList title="הסתיימו בהצלחה" rows={done} muted again={new Set(s.items.map(i => i.id))} empty="השכרות שהתקיימו יופיעו כאן אחרי התאריכים שלהן." />
            <BkList title="בוטלו או לא יצאו לפועל" rows={gone} muted empty="אין הזמנות שבוטלו." />
          </>
        )}
      </section>
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
      <ApproveDialog b={approving} clashes={approving ? clashCount(approving, mine.owner) : 0} open={!!approving} busy={acting !== null} onClose={() => setApproving(null)} onApprove={() => approving && answer(approving, 'approved', true)} />
    </>
  );
}

export function BkList({ title, rows, acting, onAnswer, muted, empty, records, again }: {
  title: string; rows: BookingRow[]; acting?: number | null; muted?: boolean;
  onAnswer?: (r: BookingRow, to: 'approved' | 'declined') => void;   // without it: rows only, no answer buttons
  empty?: ReactNode;                                                   // shown under the title when there are no rows
  records?: Map<string, RenterRecord>;                                 // owner rows: the renter's record on the site
  again?: Set<number>;                                                 // finished rentals: items still listed get "להזמין שוב"
}) {
  if (!rows.length) return empty ? <><h2 className="bk-sub">{title}</h2><p className="bk-none">{empty}</p></> : null;
  return (
    <>
      <h2 className="bk-sub">{title}{rows.length > 1 && <span className="tab-n"> {rows.length}</span>}</h2>
      <ul className={`bk-list${muted ? ' muted' : ''}`}>
        {rows.map(r => (
          <BookingCard key={r.id} r={r} all={rows} acting={acting} onAnswer={onAnswer} record={records?.get(r.other_id)} again={again?.has(r.item_id)} />
        ))}
      </ul>
    </>
  );
}
