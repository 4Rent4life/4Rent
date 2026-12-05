'use client';
// The booking banner while the item is with the renter: where the direct payment to the owner
// stands ("העברתי" / "קיבלתי" on the pickup page), the contact card, and the owner's "הפריט חזר אליי".
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { shekels, type BookingRow } from '@/lib/booking';
import { loadPaymentMarks } from '@/lib/bookings-client';
import { type Confirm } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { ContactCard } from './ContactCard';

export function PickedUp({ b, other, busy, act, ask }: {
  b: BookingRow; other: string; busy: boolean;
  act: (to: string, done: string) => void; ask: (c: Confirm) => void;
}) {
  const [marks, setMarks] = useState<{ sent: string | null; received: string | null } | null>(null);
  // b changes whenever the booking row changes (live), so the marks follow
  useEffect(() => { loadPaymentMarks(b.id).then(setMarks).catch(() => setMarks(null)); }, [b]);
  const sum = shekels(b.pay_owner_agorot);
  const renter = b.role === 'renter';
  const pay = !marks ? ''
    : marks.received ? (renter ? `התשלום של ${sum} ל${other} הוסדר.` : `אישרת שקיבלת את ${sum}.`)
    : marks.sent ? (renter ? `סימנת שהעברת את ${sum}, ומחכים לאישור הקבלה.` : `התשלום של ${sum} סומן כמועבר. קיבלת? אפשר לאשר בעמוד המסירה.`)
    : (renter ? `את ${sum} מעבירים ישירות ל${other}.` : `את ${sum} מקבלים ישירות מ${other}.`);
  return (
    <div className="next-step ok" role="region" aria-label="הפריט נמסר">
      <p><Icon name="check" /><b>הפריט נמסר, ושני הצדדים אישרו את מצבו.</b> {pay} <Link href={`/bookings/${b.id}/pickup`} className="link-btn">לעמוד המסירה</Link></p>
      <ContactCard b={b} />
      {!renter && (
        <div className="ns-actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => ask({
            title: 'הפריט חזר אליך?', ok: 'כן, הפריט חזר', cancel: 'עוד לא',
            text: `נסמן שההשכרה הסתיימה, ותוכלו לדרג אחד את השני. אם יש בעיה במצב הפריט, כדאי לכתוב ל${other} בצ'אט לפני.`,
            run: () => act('completed', 'ההשכרה הסתיימה. עכשיו אפשר לדרג'),
          })}><Icon name="check" />הפריט חזר אליי</button>
        </div>
      )}
    </div>
  );
}
