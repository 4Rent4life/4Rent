'use client';
// The item page's booking box (price and pickup place, dates, price breakdown, "שליחת בקשת הזמנה") and, on phones,
// the short price bar at the bottom of the screen. State comes from useBookingRequest.
import { useState } from 'react';
import type { Item } from '@/lib/data';
import { UNIT_LABEL } from '@/lib/data';
import { kmText } from '@/lib/geo';
import { FEE, ils, listPrice } from '@/lib/money';
import { useStore } from '@/lib/store';
import { DatePicker } from '@/components/ui/DatePicker';
import { Icon } from '@/components/ui/Icon';
import { isoDay as iso } from '@/lib/booking';
import type { BookingRequest } from './useBookingRequest';

export function BookingCard({ it, b }: { it: Item; b: BookingRequest }) {
  const { dates, fees: f } = b;
  const s = useStore(), d = s.distTo(it);
  const [split, setSplit] = useState(false);   // the reservation fee / pickup split is folded until asked for
  return (
    <aside className="book" aria-label="הזמנה">
      <div className="book-card" ref={b.bookRef}>
        <p className="book-price"><b>{ils(it.price)}</b> {UNIT_LABEL[it.unit]}</p>
        {it.ownerWeekPrice && it.unit === 'day' ? <p className="book-week">או {ils(listPrice(it.ownerWeekPrice))} לשבוע שלם</p> : null}
        {b.needsId && <p className="book-id"><Icon name="id" />לפני ההשכרה הראשונה תידרש לעבור אימות זהות חד-פעמי עם תעודה וסלפי. זה לוקח רק 2 דקות.</p>}
        <p className="book-place"><Icon name="pin" />איסוף: {it.city}{d !== null && <> · {kmText(d)} {s.near ? `מ${s.region.slice(2)}` : 'ממך'}</>}</p>
        {b.rate < FEE && <p className="book-loyal"><Icon name="award" />זו ההשכרה השלישית שלך מ{it.ownerFirstName}: דמי שריון של 5% בלבד במקום 7.5%.</p>}
        <div className="f">
          <span className="field-label" id="bDatesLbl">תאריכי השכרה</span>
          <DatePicker labelId="bDatesLbl" boxed describedBy="bDatesErr" value={dates} onChange={b.pickDates}
            isBusy={b.busyDays.size ? d => b.busyDays.has(iso(d)) : undefined} />
          <p className="err" id="bDatesErr" role="alert">{b.shownErr}</p>
        </div>
        {!dates.start ? <p className="bd-empty"><Icon name="cal" />בחרו תאריכים כדי לראות את המחיר הסופי</p> : <div className="breakdown">
          <button type="button" className="bd-toggle" aria-expanded={split} onClick={() => setSplit(v => !v)}>
            <span>{b.basis}</span>
            <span><Icon name="chev-d" />{ils(f.total)}</span>
          </button>
          {split && <>
            <div><span>דמי שריון<span aria-hidden="true">*</span></span><span>{ils(f.deposit)}</span></div>
            <div><span>תשלום ל{it.ownerFirstName} באיסוף</span><span>{ils(f.rest)}</span></div>
            <p className="bd-note"><span aria-hidden="true">* </span>דמי השריון משולמים רק לאחר אישור זמינות מ{it.ownerFirstName} לתאריכים שנבחרו.</p>
          </>}
          {it.deposit ? <p className="bd-note bd-deposit"><Icon name="shield" />פיקדון של {ils(it.deposit)} משולם ל{/^[א-ת]/.test(it.ownerFirstName ?? '') ? '' : '-'}{it.ownerFirstName} באיסוף, וחוזר אליך כשהפריט מוחזר.</p> : null}
        </div>}
        <button className="btn-primary wide" type="button" onClick={b.send}>שליחת בקשת הזמנה{it.ownerFirstName ? ` ל${it.ownerFirstName}` : ''}</button>
        <p className="m-note"><Icon name="clock" />אם בעל הפריט לא יענה תוך 24 שעות, הבקשה תיסגר ולא תחויבו.</p>
        <p className="m-note"><Icon name="lock" />אחרי שריון הפריט תקבלו את השם המלא של בעל הפריט, הטלפון וכתובת האיסוף המדויקת.</p>
      </div>
    </aside>
  );
}

/** Phones: the booking box is far down, so keep a short bar at the bottom. */
export function BookBar({ it, b }: { it: Item; b: BookingRequest }) {
  const { dates } = b;
  return (
    <div className={`book-bar${b.bookSeen ? ' is-hidden' : ''}`} aria-hidden={b.bookSeen || undefined}>
      {!dates.start && b.needsId && <p className="book-bar-id"><Icon name="id" />לפני ההשכרה הראשונה תידרש לעבור אימות זהות</p>}
      <p><b>{ils(it.price)}</b> {UNIT_LABEL[it.unit]}{dates.start && <span>{ils(b.fees.deposit)} עכשיו, השאר באיסוף</span>}</p>
      <button type="button" className="btn-primary sm" onClick={() => {
        const box = document.querySelector('.book');
        box?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        if (dates.start) b.send();
      }}>{dates.start ? 'שליחת בקשה' : 'בחירת תאריכים'}</button>
    </div>
  );
}
