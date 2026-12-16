'use client';
// "צריך לאמת זהות": the site-wide popup (like "יש להתחבר קודם") for when an action is refused
// because the identity check is missing, wherever that happens (useDialogs.toast opens it
// instead of an error line). It says what the check is and why, and runs it inside the page
// (DiditFrame); when Didit approves, the popup closes and a short note says it worked.
import { useCallback, useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { createIdentityCheck, loadIdentity, type IdentityStatus } from '@/lib/identity';
import { errorText } from '@/lib/errors';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { IdentityWhy } from './IdentityWhy';
import { DiditFrame } from './DiditFrame';

export function IdentityDialog() {
  const s = useStore();
  const { open, toast } = s;
  const next = s.dialogs.identity;
  const [status, setStatus] = useState<IdentityStatus>('unverified');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const close = () => { if (!busy) open('identity', null); };

  const settle = useCallback((r: IdentityStatus) => {
    setUrl(null);
    if (r === 'approved') { open('identity', null); toast('הזהות אומתה בהצלחה. אפשר להמשיך.'); return; }
    setStatus(r);
    if (r === 'pending') setErr('סיימת את האימות, והתשובה מ-Didit עוד בדרך. אפשר לנסות שוב בעוד רגע.');
  }, [open, toast]);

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
    try { const r = await createIdentityCheck(next); if ('url' in r) setUrl(r.url); else settle(r.status); }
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
      <DiditFrame url={url} onResult={settle} onClose={() => setUrl(null)} />
    </Modal>
  );
}
