'use client';
// The banner at the top of a booking: what is going on and the next action for me.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { rangeLong, shekels, statusInfo, timeLeft, type BookingRow } from '@/lib/booking';
import { type Confirm } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { ContactCard } from './ContactCard';
import { Completed } from './Completed';
import { PickedUp } from './PickedUp';
import { ApproveDialog } from './ApproveDialog';

/** The banner under the chat header: where things stand and the one thing to do now. */
export function NextStep({ b, other, busy, act, ask, onPay }: {
  b: BookingRow; other: string; busy: boolean;
  act: (to: string, done: string) => void; ask: (c: Confirm) => void; onPay?: () => void;
}) {
  const [, tick] = useState(0);
  const [approving, setApproving] = useState(false);   // the rental terms before approving
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 60e3); return () => clearInterval(t); }, []);
  const dates = rangeLong(b.first_day, b.last_day);
  const left = timeLeft(b.expires_at);

  if (b.status === 'requested' && b.role === 'owner') return (
    <div className="next-step ask" role="region" aria-label="הבקשה מחכה לתשובה שלך">
      <p><b>{other} רוצה לשכור את הפריט ב{dates}.</b> הוא פנוי?{left && <span className="ns-left"><Icon name="clock" />{left} לענות</span>}</p>
      <div className="ns-actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => setApproving(true)}><Icon name="check" />כן, פנוי. מאשר/ת</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => ask({
          title: 'הפריט לא פנוי בתאריכים האלה?', danger: true, ok: 'כן, לדחות',
          text: `נשלח ל${other} הודעה שהפריט לא פנוי. לא תהיה לזה השפעה על הדירוג שלך.`, run: () => act('declined', 'הבקשה נדחתה'),
        })}>לא פנוי</button>
      </div>
      <ApproveDialog b={b} open={approving} busy={busy} onClose={() => setApproving(false)}
        onApprove={() => { setApproving(false); act('approved', `אישרת! ${other} קיבל/ה הודעה, והצ'אט פתוח`); }} />
    </div>
  );
  if (b.status === 'requested') return (
    <div className="next-step wait" role="status">
      <Icon name="clock" /><p><b>מחכים לאישור של {other}.</b> שלחנו לו/ה מייל. {left ? `נשאר ${left.replace('עוד ', '')} לענות.` : ''} לא תחויבו עד שיאשר/תאשר.</p>
    </div>
  );
  if (b.status === 'approved' && b.role === 'renter') return (
    <div className="next-step ask" role="region" aria-label="שריון הפריט">
      <p><b>הבקשה אושרה, הפריט פנוי בשבילך.</b> כדי לסגור את ההזמנה משלמים עכשיו את דמי השריון, ואז מקבלים את הטלפון וכתובת האיסוף.</p>
      <div className="ns-actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={onPay}><Icon name="lock" />שריון הפריט ({shekels(b.deposit_agorot)})</button>
      </div>
    </div>
  );
  if (b.status === 'approved') return (
    <div className="next-step ok" role="status">
      <Icon name="check" /><p><b>אישרת את ההזמנה.</b> מחכים שדמי השריון ישולמו. אחרי התשלום תקבלו כאן את פרטי הקשר. בינתיים אפשר לתאם בצ&apos;אט.</p>
    </div>
  );
  if (b.status === 'paid') {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const pickupDay = b.first_day.slice(0, 10) <= today;
    return (
      <div className={`next-step ${pickupDay ? 'ask' : 'ok'}`} role="region" aria-label="הפריט שוריין">
        {pickupDay ? (
          <>
            <p><b>היום יום האיסוף.</b> במסירה כל אחד מכם מתעד את הפריט בטלפון שלו: צילום, בדיקה קצרה ושליחה. אחר כך מעבירים את התשלום.</p>
            <div className="ns-actions"><Link href={`/bookings/${b.id}/pickup`} className="btn-primary"><Icon name="camera" />לתיעוד המסירה</Link></div>
          </>
        ) : (
          <p className="ns-hang"><Icon name="check" /><span><b>הפריט שוריין.</b> האיסוף: {new Date(`${b.first_day.slice(0, 10)}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}. באותו יום ייפתח כאן תיעוד המסירה: צילום, בדיקה קצרה ושליחה, כל אחד מהטלפון שלו.</span></p>
        )}
        <ContactCard b={b} />
      </div>
    );
  }
  if (b.status === 'picked_up') return <PickedUp b={b} other={other} />;
  if (b.status === 'completed') return <Completed b={b} other={other} />;
  const st = statusInfo(b.status, b.role);
  const why = b.status === 'declined' ? `${other} לא יכול/ה בתאריכים האלה. לא חויבת בכלום.`
    : b.status === 'expired' ? 'לא התקבלה תשובה תוך 24 שעות, אז הבקשה פגה. לא חויבת בכלום.' : 'ההזמנה בוטלה.';
  return (
    <div className={`next-step ${st.tone === 'done' ? 'ok' : 'closed'}`} role="status">
      <Icon name={st.icon} /><p><b>{st.label}.</b> {why}</p>
      {b.role === 'renter' && st.tone === 'bad' && <Link href="/#items" className="btn-ghost sm">לחיפוש פריט אחר</Link>}
    </div>
  );
}
