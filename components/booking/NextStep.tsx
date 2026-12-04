'use client';
// The banner at the top of a booking: what is going on and the next action for me.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { rangeLong, shekels, statusInfo, timeLeft, type BookingRow } from '@/lib/booking';
import { type Confirm } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { ContactCard } from './ContactCard';
import { Completed } from './Completed';

/** The banner under the chat header: where things stand and the one thing to do now. */
export function NextStep({ b, other, busy, act, ask, onPay }: {
  b: BookingRow; other: string; busy: boolean;
  act: (to: string, done: string) => void; ask: (c: Confirm) => void; onPay?: () => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 60e3); return () => clearInterval(t); }, []);
  const dates = rangeLong(b.first_day, b.last_day);
  const left = timeLeft(b.expires_at);

  if (b.status === 'requested' && b.role === 'owner') return (
    <div className="next-step ask" role="region" aria-label="הבקשה מחכה לתשובה שלך">
      <p><b>{other} רוצה לשכור את הפריט ב{dates}.</b> הוא פנוי?{left && <span className="ns-left"><Icon name="clock" />{left} לענות</span>}</p>
      <div className="ns-actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => act('approved', `אישרת! ${other} קיבל/ה הודעה, והצ'אט פתוח`)}><Icon name="check" />כן, פנוי. מאשר/ת</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => ask({
          title: 'הפריט לא פנוי בתאריכים האלה?', danger: true, ok: 'כן, לדחות',
          text: `נשלח ל${other} הודעה שהפריט לא פנוי. לא תהיה לזה השפעה על הדירוג שלך.`, run: () => act('declined', 'הבקשה נדחתה'),
        })}>לא פנוי</button>
      </div>
    </div>
  );
  if (b.status === 'requested') return (
    <div className="next-step wait" role="status">
      <Icon name="clock" /><p><b>מחכים לאישור של {other}.</b> שלחנו לו/ה מייל. {left ? `נשאר ${left.replace('עוד ', '')} לענות.` : ''} לא תחויבו עד שיאשר/תאשר.</p>
    </div>
  );
  if (b.status === 'approved' && b.role === 'renter') return (
    <div className="next-step ask" role="region" aria-label="תשלום דמי התפעול">
      <p><b>{other} אישר שהפריט פנוי בשבילך.</b> כדי לסגור את ההזמנה משלמים עכשיו את דמי התפעול, ואז מקבלים את הטלפון וכתובת האיסוף.</p>
      <div className="ns-actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={onPay}><Icon name="lock" />תשלום דמי התפעול {shekels(b.deposit_agorot)}</button>
      </div>
    </div>
  );
  if (b.status === 'approved') return (
    <div className="next-step ok" role="status">
      <Icon name="check" /><p><b>אישרת את ההזמנה.</b> מחכים ש{other} ישלם את דמי התפעול. אחרי התשלום תקבלו כאן את פרטי הקשר. בינתיים אפשר לתאם בצ&apos;אט.</p>
    </div>
  );
  if (b.status === 'paid') {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const pickupDay = b.first_day.slice(0, 10) <= today;
    return (
      <div className={`next-step ${pickupDay ? 'ask' : 'ok'}`} role="region" aria-label="ההזמנה סגורה">
        {pickupDay ? (
          <>
            <p><b>היום יום האיסוף.</b> לפני המסירה מצלמים את הפריט, ושני הצדדים מאשרים שהוא במצב טוב. אחר כך מעבירים את התשלום.</p>
            <div className="ns-actions"><Link href={`/bookings/${b.id}/pickup`} className="btn-primary"><Icon name="camera" />צילום ואישור מצב הפריט</Link></div>
          </>
        ) : (
          <p><Icon name="check" /><b>ההזמנה סגורה, דמי התפעול שולמו.</b> האיסוף: {new Date(`${b.first_day.slice(0, 10)}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}. באותו יום ייפתח כאן שלב קצר של צילום ואישור מצב הפריט.</p>
        )}
        <ContactCard b={b} />
      </div>
    );
  }
  if (b.status === 'picked_up') return (
    <div className="next-step ok" role="region" aria-label="הפריט נמסר">
      <p><Icon name="check" /><b>הפריט נמסר, ושני הצדדים אישרו את מצבו.</b> {b.role === 'renter' ? `את ${shekels(b.pay_owner_agorot)} מעבירים ישירות ל${other}.` : `${other} מעביר לך ${shekels(b.pay_owner_agorot)} ישירות.`} <Link href={`/bookings/${b.id}/pickup`} className="link-btn">לתמונות מהמסירה</Link></p>
      <ContactCard b={b} />
      {b.role === 'owner' && (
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
