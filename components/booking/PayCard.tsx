'use client';
// Pickup day: "העברתי" / "קיבלתי" for the rest of the price (paid directly, record only).
import { useState, type ReactNode } from 'react';
import { shekels, type BookingRow } from '@/lib/booking';
import { markOwnerPayment, type PickupState } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';

/** After the handover: the amount paid directly to the owner, and the two marks (העברתי / קיבלתי). */
export function PayCard({ b, other, p, onDone, back, demo }: {
  b: BookingRow; other: string; p: PickupState | null; onDone: () => void; back: ReactNode; demo?: boolean;
}) {
  const s = useStore();
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const renter = b.role === 'renter';
  const sent = p?.paySent ?? null, got = p?.payReceived ?? null;
  const when = (iso: string) => new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  const mark = async () => {
    if (demo) { s.toast('זו תצוגה לדוגמה'); return; }
    setBusy(true); setErr('');
    try { await markOwnerPayment(b.id); s.toast(renter ? 'סימנת שהתשלום הועבר' : 'אישרת שהתשלום התקבל'); onDone(); }
    catch (e) { setErr(errorText(e, 'לא הצלחנו לשמור. נסו שוב.')); }
    finally { setBusy(false); }
  };
  return (
    <section className="pk-card pk-pay" aria-labelledby="pkPay">
      <h2 id="pkPay">{renter ? `התשלום ל${other}` : 'התשלום אליך'}
        <span className={`pk-ok${got ? ' yes' : ''}`}>{got ? <><Icon name="check" />הוסדר</> : sent ? 'הועבר, מחכה לאישור' : 'עוד לא הוסדר'}</span>
      </h2>
      <p className="amount">{shekels(b.pay_owner_agorot)}</p>
      <p className="pk-none">
        {renter
          ? `את הסכום הזה מעבירים ישירות ל${other}: במזומן, ב-Bit, ב-PayBox או בהעברה בנקאית, מה שנוח לשניכם.`
          : `${other} מעביר לך את הסכום הזה ישירות: במזומן, ב-Bit, ב-PayBox או בהעברה בנקאית.`}
        {' '}4Rent לא מחזיקה את הכסף הזה. הסימון כאן נשמר כתיעוד לשניכם.
      </p>
      <ol className="pk-marks">
        <li className={sent ? 'done' : ''}><Icon name={sent ? 'check' : 'clock'} />{renter ? 'העברתי את התשלום' : `${other} סימן שהעביר`}{sent && <small> · {when(sent)}</small>}</li>
        <li className={got ? 'done' : ''}><Icon name={got ? 'check' : 'clock'} />{renter ? `${other} אישר שקיבל` : 'קיבלתי את התשלום'}{got && <small> · {when(got)}</small>}</li>
      </ol>
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      {renter && !sent && !got && <button type="button" className="btn-primary" disabled={busy} aria-busy={busy} onClick={mark}><Icon name="check" />העברתי את התשלום</button>}
      {!renter && !got && <button type="button" className="btn-primary" disabled={busy} aria-busy={busy} onClick={mark}><Icon name="check" />קיבלתי את התשלום</button>}
      {back}
    </section>
  );
}
