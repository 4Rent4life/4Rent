'use client';
// The booking banner while the item is with the renter: where the direct payment to the owner
// stands ("העברתי" / "קיבלתי" on the handover page), the contact card, and the way into the
// return documentation (both sides document the return; then the rental closes).
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { shekels, type BookingRow } from '@/lib/booking';
import { loadPaymentMarks } from '@/lib/bookings-client';
import { Icon } from '@/components/ui/Icon';
import { ContactCard } from './ContactCard';

export function PickedUp({ b, other }: { b: BookingRow; other: string }) {
  const [marks, setMarks] = useState<{ sent: string | null; received: string | null } | null>(null);
  // b changes whenever the booking row changes (live), so the marks follow
  useEffect(() => { loadPaymentMarks(b.id).then(setMarks).catch(() => setMarks(null)); }, [b]);
  const sum = shekels(b.pay_owner_agorot);
  const renter = b.role === 'renter';
  const pay = !marks ? ''
    : marks.received ? 'התשלום הוסדר.'
    : marks.sent ? (renter ? 'סימנת שהעברת. מחכים לאישור.' : `${other} סימן/ה שהעביר/ה ${sum}.`)
    : (renter ? `${sum} מעבירים ישירות ל${other}.` : `${sum} מקבלים ישירות מ${other}.`);
  return (
    <div className="next-step ok" role="region" aria-label="הפריט נמסר">
      <p><Icon name="check" /><b>הפריט נמסר ותועד.</b> {pay}</p>
      <ContactCard b={b} />
      <div className="ns-actions">
        <Link href={`/bookings/${b.id}/pickup`} className="btn-primary"><Icon name="camera" />תיעוד ההחזרה</Link>
      </div>
    </div>
  );
}
