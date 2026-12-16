'use client';
// The owner's "yes, it's free": before approving a request the owner reads the rental terms and
// ticks "I agree" (the renter did the same with the request). Used on the bookings list and on
// the booking page. An owner who has not verified their identity yet does that first (first rental).
import { useEffect, useState } from 'react';
import { rangeLong, type BookingRow } from '@/lib/booking';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { TermsCard } from '@/components/handover/TermsCard';
import { Tick } from '@/components/handover/Tick';
import { IdentityStep } from '@/components/identity/IdentityStep';
import { useIdentity } from '@/components/identity/useIdentity';

export function ApproveDialog({ b, clashes = 0, open, busy, onClose, onApprove }: {
  b: BookingRow | null; clashes?: number; open: boolean; busy: boolean; onClose: () => void; onApprove: () => void;
}) {
  const [ok, setOk] = useState(false);
  const [recheck, setRecheck] = useState(0);
  const [verified, setVerified] = useState(false);   // just verified in this dialog: say so above the terms
  const idn = useIdentity(open, recheck);
  useEffect(() => { if (open) { setOk(false); setVerified(false); } }, [open]);
  if (!b) return null;
  const other = b.other_first_name || 'השוכר';
  return (
    <Modal open={open} onClose={() => { if (!busy) onClose(); }} className="modal modal-sm" labelledBy="apTitle">
      <div className="modal-body publish-form">
        <h2 id="apTitle" tabIndex={-1} data-autofocus>לאשר את הבקשה של {other}?</h2>
        <p className="hint">{b.item_title} · {rangeLong(b.first_day, b.last_day)}. אחרי האישור ייפתח ביניכם צ&apos;אט, ושם מתאמים את האיסוף.</p>
        {clashes > 0 && <p className="hint ap-clash"><Icon name="cal" />{clashes === 1 ? 'יש בקשה נוספת לאותם תאריכים. אחרי אישור הבקשה הזו, הבקשה האחרת תידחה ונעדכן את מי ששלח אותה.' : `יש עוד ${clashes} בקשות לאותם תאריכים. אחרי אישור הבקשה הזו הן יידחו, ונעדכן את השוכרים.`}</p>}
        {idn?.required ? <IdentityStep id={idn} next={`/bookings/${b.id}`} onVerified={() => { setVerified(true); setRecheck(n => n + 1); }} /> : <>
        {verified && <p className="id-ok" role="status"><Icon name="check" />הזהות אומתה. אפשר לאשר את הבקשה.</p>}
        <TermsCard />
        <div className="ns-actions ap-actions">
          <Tick checked={ok} onChange={setOk}>קראתי והסכמתי לתנאי ההשכרה</Tick>
          <button type="button" className="btn-primary" disabled={!ok || busy} aria-busy={busy} onClick={onApprove}><Icon name="check" />כן, פנוי. אישור</button>
          {!ok && !busy && <p className="hint-sm center">כדי לאשר, צריך לסמן את התיבה &quot;קראתי והסכמתי&quot;.</p>}
          <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>חזרה</button>
        </div>
        </>}
      </div>
    </Modal>
  );
}
