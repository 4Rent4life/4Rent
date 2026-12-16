'use client';
// "אימות זהות": shown in the request and approve dialogs instead of the send button, when the
// user has not verified yet. One check, once: an ID card or a driving licence and a selfie,
// done inside our page (DiditFrame). When Didit approves, onVerified lets the dialog carry on
// right where it was (the dates and the note stay); Didit's own page is only the fallback.
// To make the tap open Didit at once, the check is prepared as soon as the step shows (Didit
// doesn't charge for a check that is never opened), and Didit's "Approved" hint shows the
// success right away while the database's answer is still on its way.
import { useCallback, useEffect, useRef, useState } from 'react';
import { preconnect } from 'react-dom';
import { DIDIT_ORIGIN } from '@/lib/didit-messages';
import { createIdentityCheck, waitForIdentity, type Identity, type IdentityStatus } from '@/lib/identity';
import { errorText } from '@/lib/errors';
import { Icon } from '@/components/ui/Icon';
import { IdentityWhy } from './IdentityWhy';
import { DiditFrame } from './DiditFrame';

export function IdentityStep({ id, next, onVerified }: { id: Identity; next: string; onVerified?: () => void }) {
  // open the connection to Didit while the user reads the step, so the frame starts sooner after the tap
  preconnect(DIDIT_ORIGIN);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState<IdentityStatus>(id.status);
  const [url, setUrl] = useState<string | null>(null);
  const [late, setLate] = useState(false);   // Didit finished, but its answer hasn't reached us yet
  const [opened, setOpened] = useState(false);   // the frame was opened in this dialog (then: "המשך האימות")
  // the check prepared in the background when the step shows; the tap uses it, once
  const ready = useRef<ReturnType<typeof createIdentityCheck> | null>(null);
  const canStart = status !== 'in_review' && status !== 'approved';
  useEffect(() => {
    if (!canStart || ready.current) return;
    const p = createIdentityCheck(next);
    p.catch(() => { /* the tap asks again */ });
    ready.current = p;
  }, [canStart, next]);

  const settle = useCallback((s: IdentityStatus) => {
    setUrl(null); setStatus(s); setLate(s === 'pending');
    if (s === 'approved') onVerified?.();
  }, [onVerified]);

  const start = async () => {
    setBusy(true); setErr(''); setLate(false);
    const prepared = ready.current;
    ready.current = null;   // a session is used once: a second tap (after closing) asks for a new one
    try {
      const r = await (prepared ? prepared.catch(() => createIdentityCheck(next)) : createIdentityCheck(next));
      if ('url' in r) { setUrl(r.url); setOpened(true); } else settle(r.status);
    }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  };

  const askAgain = async () => {
    setBusy(true);
    try { settle(await waitForIdentity(8000)); } finally { setBusy(false); }
  };

  if (status === 'in_review') return (
    <div className="id-step" role="status">
      <p className="id-title"><Icon name="shield" />האימות שלך בבדיקה אצלנו</p>
      <p className="hint-sm">נעדכן אותך במייל ברגע שהבדיקה תסתיים, ואז אפשר יהיה להמשיך.</p>
    </div>
  );

  if (status === 'approved') return (
    <div className="id-step" role="status">
      <p className="id-title"><Icon name="check" />הזהות אומתה בהצלחה</p>
    </div>
  );

  return (
    <div className="id-step">
      <p className="id-title"><Icon name="shield" />{status === 'declined' ? 'האימות הקודם לא הצליח, אפשר לנסות שוב' : 'לפני ההשכרה הראשונה: אימות זהות'}</p>
      {late
        ? <p className="hint-sm" role="status">סיימת את האימות, והתשובה מ-Didit עוד בדרך. זה לוקח בדרך כלל כמה שניות.</p>
        : <IdentityWhy />}
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      {late
        ? <button type="button" className="btn-primary wide" onClick={askAgain} disabled={busy} aria-busy={busy}>{busy ? 'בודקים…' : 'לבדוק שוב'}</button>
        : <button type="button" className="btn-primary wide" onClick={start} disabled={busy} aria-busy={busy}>
          {busy ? 'פותחים…' : opened ? 'המשך האימות' : status === 'declined' ? 'לנסות שוב' : 'לאימות זהות'}
        </button>}
      <DiditFrame url={url} onResult={settle} onClose={() => setUrl(null)}
        onHint={h => { if (h === 'Approved') { setUrl(null); setStatus('approved'); } }} />
    </div>
  );
}
