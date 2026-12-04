'use client';
// Paying the operating fees (test mode until a payment provider is connected).
import { useState } from 'react';
import { shekels, type BookingRow } from '@/lib/booking';
import { payBooking, paymentsMode } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { errorText } from '@/lib/errors';

/** Paying the operating fees. Test mode: nothing is charged (see app/api/bookings/[id]/pay). */
export function PayDialog({ b, other, open, onClose, onPaid }: { b: BookingRow; other: string; open: boolean; onClose: () => void; onPaid: () => void }) {
  const s = useStore();
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const mode = paymentsMode();
  const pay = async () => {
    setBusy(true); setErr('');
    try { await payBooking(b.id); s.toast('התשלום התקבל. פרטי האיסוף מחכים לך בעמוד ההזמנה'); onPaid(); }
    catch (e) { setErr(errorText(e, 'התשלום לא עבר. נסו שוב.')); }
    finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={() => { if (!busy) onClose(); }} className="modal modal-sm" labelledBy="payTitle">
      <div className="modal-body publish-form req">
        <h2 id="payTitle">תשלום דמי התפעול</h2>
        <dl className="req-facts">
          <div><dt>משלמים עכשיו באתר</dt><dd>{shekels(b.deposit_agorot)}</dd></div>
          <div className="sub"><dt>ל{other} באיסוף, ישירות</dt><dd>{shekels(b.pay_owner_agorot)}</dd></div>
          <div className="sub total"><dt>סך הכול להשכרה</dt><dd>{shekels(b.deposit_agorot + b.pay_owner_agorot)}</dd></div>
        </dl>
        <p className="hint-sm">אחרי התשלום מקבלים את השם המלא והטלפון של {other} ואת כתובת האיסוף. אם {other} יבטל, דמי התפעול יוחזרו במלואם.</p>
        {mode === 'test'
          ? <p className="pay-test"><Icon name="help" /><span><b>מצב בדיקה:</b> לא יחויב כסף אמיתי. באתר החי ייפתח כאן דף תשלום מאובטח (כרטיס אשראי, Bit, Apple Pay או Google Pay).</span></p>
          : <p className="pay-test"><Icon name="clock" /><span>התשלום באתר ייפתח בקרוב. בינתיים אפשר להמשיך לתאם בצ&apos;אט.</span></p>}
        <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
        <button type="button" className="btn-primary wide" disabled={busy || mode !== 'test'} aria-busy={busy} onClick={pay}>
          {busy ? 'מעבדים…' : mode === 'test' ? `אישור תשלום (בדיקה) ${shekels(b.deposit_agorot)}` : 'בקרוב'}
        </button>
      </div>
    </Modal>
  );
}
