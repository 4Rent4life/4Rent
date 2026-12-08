'use client';
// The booking details: item, dates, money, the steps, and the photos from the start of the
// rental once the item was handed over.
import { useState } from 'react';
import Link from 'next/link';
import { isOpen, rangeShort, shekels, type BookingRow } from '@/lib/booking';
import { paymentsMode } from '@/lib/bookings-client';
import { coverOf } from './BookingBits';
import { Icon } from '@/components/ui/Icon';
import { useStore } from '@/lib/store';
import { StartPhotos } from './StartPhotos';
import { ReportButton } from '@/components/report/ReportButton';

export function Details({ b, other }: { b: BookingRow; other: string }) {
  const s = useStore();
  const [calc, setCalc] = useState(false);
  const photo = coverOf(b, 320);
  const pct = Math.round((b.owner_fee_agorot / b.price_agorot) * 1000) / 10;   // 7.5, or 5 on a third rental
  const steps = [
    { label: 'נשלחה בקשה', done: true },
    { label: 'בעל הפריט אישר', done: !!b.responded_at && b.status !== 'declined' },
    { label: 'שריון הפריט', done: !!b.paid_at, soon: !b.paid_at && paymentsMode() === 'off' },
    { label: 'איסוף: צילום ואישור מצב הפריט', done: !!b.picked_up_at },
    { label: 'החזרה', done: !!b.completed_at },
  ];
  const rentalTotal = b.role === 'renter' ? b.deposit_agorot + b.pay_owner_agorot : b.price_agorot;
  const unitsText = b.price_unit === 'week'
    ? (b.units === 1 ? 'שבוע אחד' : `${b.units} שבועות`)
    : (b.units === 1 ? 'יום אחד' : `${b.units} ימים`);
  const closed = !isOpen(b.status) && b.status !== 'completed';
  return (
    <div className="bk-det">
      <Link href={`/item/${b.item_id}`} className="bk-det-item">
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" />
          : <span className="req-ph"><Icon name="key" /></span>}
        <span><b>{b.item_title}</b><small><Icon name="pin" />{b.item_city}</small></span>
        <Icon name="chev-l" />
      </Link>
      <dl className="req-facts">
        <div><dt><Icon name="cal" />תאריכים</dt><dd>{rangeShort(b.first_day, b.last_day)}</dd></div>
        <div><dt>{b.role === 'owner' ? 'שוכר/ת' : 'בעל/ת הפריט'}</dt><dd>{other}</dd></div>
        <div><dt>{b.role === 'renter' ? 'מחיר ההשכרה' : 'המחיר שקבעת'}</dt><dd>
          <button type="button" className="bk-expand" aria-expanded={calc} aria-label="איך המחיר מחושב" onClick={() => setCalc(v => !v)}>
            {shekels(rentalTotal)}<Icon name="chev-d" />
          </button>
        </dd></div>
        {calc && <div className="sub bk-calc"><dd>{unitsText} × {shekels(Math.round(rentalTotal / b.units))}</dd></div>}
        {b.role === 'renter' ? (<>
          <div className="sub"><dt>דמי שריון באתר</dt><dd>{shekels(b.deposit_agorot)}</dd></div>
          <div className="sub"><dt>ל{other} באיסוף</dt><dd>{shekels(b.pay_owner_agorot)}</dd></div>
        </>) : (<>
          <div className="sub"><dt>דמי שריון ({pct}%)</dt><dd>{shekels(b.owner_fee_agorot)}</dd></div>
          <div className="sub total"><dt>תקבל/י באיסוף</dt><dd>{shekels(b.pay_owner_agorot)}</dd></div>
        </>)}
      </dl>
      {!closed && (
        <ol className="bk-steps" aria-label="שלבי ההזמנה">
          {steps.map(st => (
            <li key={st.label} className={st.done ? 'done' : ''}>
              <span className="dot" aria-hidden="true">{st.done && <Icon name="check" />}</span>
              {st.label}{st.soon && !st.done && <small> · בקרוב באתר</small>}
              <span className="sr-only">{st.done ? ' (הושלם)' : ''}</span>
            </li>
          ))}
        </ol>
      )}
      {(b.status === 'picked_up' || b.status === 'completed') && s.user && <StartPhotos bookingId={b.id} me={s.user.id} other={other} />}
      <div className="rp-line"><ReportButton type="message" target={String(b.id)} label={`דיווח על השיחה עם ${other}`} subject="השיחה" /></div>
    </div>
  );
}
