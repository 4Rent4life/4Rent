'use client';
// The booking details: item, dates, money and the cancel link.
import Link from 'next/link';
import { isOpen, rangeLong, shekels, type BookingRow } from '@/lib/booking';
import { paymentsMode } from '@/lib/bookings-client';
import { UNIT_LABEL } from '@/lib/data';
import { coverOf } from './BookingBits';
import { Icon } from '@/components/ui/Icon';

export function Details({ b, other }: { b: BookingRow; other: string }) {
  const photo = coverOf(b, 320);
  const steps = [
    { label: 'נשלחה בקשה', done: true },
    { label: 'בעל הפריט אישר', done: !!b.responded_at && b.status !== 'declined' },
    { label: 'תשלום דמי התפעול', done: !!b.paid_at, soon: !b.paid_at && paymentsMode() === 'off' },
    { label: 'איסוף: צילום ואישור מצב הפריט', done: !!b.picked_up_at },
    { label: 'החזרה', done: !!b.completed_at },
  ];
  const closed = !isOpen(b.status) && b.status !== 'completed';
  return (
    <div className="bk-det">
      <Link href={`/item/${b.item_id}`} className="bk-det-item">
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" />
          : <span className="req-ph"><Icon name="key" /></span>}
        <span><b>{b.item_title}</b><small>{b.item_city} · לדף הפריט</small></span>
      </Link>
      <dl className="req-facts">
        <div><dt><Icon name="cal" />תאריכים</dt><dd>{rangeLong(b.first_day, b.last_day)}</dd></div>
        <div><dt>{b.role === 'owner' ? 'שוכר/ת' : 'בעל/ת הפריט'}</dt><dd>{other}</dd></div>
        <div><dt>{b.role === 'renter' ? 'מחיר ההשכרה' : 'המחיר שקבעת'}</dt><dd>{shekels(b.role === 'renter' ? b.deposit_agorot + b.pay_owner_agorot : b.price_agorot)} <small>({b.units} × {UNIT_LABEL[b.price_unit].replace(/^ל/, '')})</small></dd></div>
        {b.role === 'renter' ? (<>
          <div className="sub"><dt>דמי תפעול באתר</dt><dd>{shekels(b.deposit_agorot)}</dd></div>
          <div className="sub"><dt>ל{other} באיסוף</dt><dd>{shekels(b.pay_owner_agorot)}</dd></div>
        </>) : (<>
          <div className="sub"><dt>דמי תפעול (7.5%)</dt><dd>−{shekels(b.owner_fee_agorot)}</dd></div>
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
    </div>
  );
}
