'use client';
// "צריך לאמת זהות": the site-wide popup (like "יש להתחבר קודם") for when an action is refused
// because the identity check is missing, wherever that happens (useDialogs.toast opens it
// instead of an error line). It says what the check is and why, and starts it; the user comes
// back to the same page, where VerifiedDialog says it worked.
import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { loadIdentity, startIdentityCheck, type IdentityStatus } from '@/lib/identity';
import { errorText } from '@/lib/errors';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { IdentityWhy } from './IdentityWhy';

export function IdentityDialog() {
  const s = useStore();
  const { open, toast } = s;
  const next = s.dialogs.identity;
  const [status, setStatus] = useState<IdentityStatus>('unverified');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const close = () => { if (!busy) open('identity', null); };

  useEffect(() => {
    if (!next) return;
    setErr(''); setStatus('unverified');
    let live = true;
    loadIdentity().then(r => {
      if (!live || !r) return;
      if (!r.required) { open('identity', null); toast('הזהות שלך כבר מאומתת. אפשר לנסות שוב.'); return; }
      setStatus(r.status);
    }).catch(() => { /* keep the default: offer the check */ });
    return () => { live = false; };
  }, [next, open, toast]);

  const start = async () => {
    if (!next) return;
    setBusy(true); setErr('');
    try { const r = await startIdentityCheck(next); if (r) setStatus(r); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  };

  const review = status === 'in_review';
  return (
    <Modal open={!!next} onClose={close} className="modal modal-sm" labelledBy="idTitle" closeButton={false}>
      <div className="gate id-gate">
        <span className="gate-ic id-gate-ic"><Icon name="shield" /></span>
        <h2 id="idTitle">{review ? 'האימות שלך בבדיקה' : status === 'declined' ? 'האימות הקודם לא הצליח' : 'צריך לאמת זהות'}</h2>
        {review
          ? <p>בודקים את הפרטים שלך, ונעדכן אותך במייל ברגע שזה יסתיים. אחר כך אפשר יהיה להמשיך.</p>
          : <><p>לפני ההשכרה הראשונה, פעם אחת בלבד.</p><IdentityWhy /></>}
        <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
        <div className="gate-actions">
          {review
            ? <button className="btn-primary" type="button" onClick={close}>הבנתי</button>
            : <>
              <button className="btn-primary" type="button" onClick={start} disabled={busy} aria-busy={busy}>
                {busy ? 'פותחים…' : status === 'pending' ? 'המשך האימות' : status === 'declined' ? 'לנסות שוב' : 'לאימות זהות'}
              </button>
              <button className="btn-ghost" type="button" onClick={close} disabled={busy}>לא עכשיו</button>
            </>}
        </div>
      </div>
    </Modal>
  );
}
