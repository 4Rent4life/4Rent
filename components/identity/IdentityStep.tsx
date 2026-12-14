'use client';
// "אימות זהות": shown in the request and approve dialogs instead of the send button, when the
// user has not verified yet. One check, once: an ID card or a driving licence and a selfie,
// done on Didit's page, then back here (/verify/done).
import { useState } from 'react';
import { startIdentityCheck, type Identity } from '@/lib/identity';
import { errorText } from '@/lib/errors';
import { Icon } from '@/components/ui/Icon';
import { IdentityWhy } from './IdentityWhy';

export function IdentityStep({ id, next }: { id: Identity; next: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState(id.status);

  const start = async () => {
    setBusy(true); setErr('');
    try { const s = await startIdentityCheck(next); if (s) setStatus(s); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  };

  if (status === 'in_review') return (
    <div className="id-step" role="status">
      <p className="id-title"><Icon name="shield" />האימות שלך בבדיקה אצלנו</p>
      <p className="hint-sm">נעדכן אותך במייל ברגע שהבדיקה תסתיים, ואז אפשר יהיה להמשיך.</p>
    </div>
  );

  return (
    <div className="id-step">
      <p className="id-title"><Icon name="shield" />{status === 'declined' ? 'האימות הקודם לא הצליח, אפשר לנסות שוב' : 'לפני ההשכרה הראשונה: אימות זהות'}</p>
      <IdentityWhy />
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      <button type="button" className="btn-primary wide" onClick={start} disabled={busy} aria-busy={busy}>
        {busy ? 'פותחים…' : status === 'pending' ? 'המשך האימות' : status === 'declined' ? 'לנסות שוב' : 'לאימות זהות'}
      </button>
    </div>
  );
}
