'use client';
// The identity check inside our page: Didit's flow (ID photo, then a selfie) in a frame over the
// page, so the user never leaves the site and comes back to the dialog they were in, with the
// dates and note still there. Didit tells the frame's parent what happens by postMessage
// (https://docs.didit.me/integration/web-sdks/incontext-iframe). Its "completed" is only a hint:
// the real decision reaches the database by webhook, so we then ask the database (waitForIdentity).
// If the frame can't run the check (no camera allowed in a frame, or it doesn't load), we offer
// Didit's own page instead, which comes back to /verify/done as before.
import { useEffect, useRef, useState } from 'react';
import { waitForIdentity, type IdentityStatus } from '@/lib/identity';
import { completedStatus, embeddedUrl, readDiditMessage } from '@/lib/didit-messages';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

const LOAD_MS = 20000;   // no sign of life from Didit by then: offer its own page

type Phase = 'loading' | 'ready' | 'checking' | 'fallback';

export function DiditFrame({ url, onResult, onClose, onHint }: {
  url: string | null;
  /** the database's answer after Didit finished ('pending' if it didn't come in time) */
  onResult: (s: IdentityStatus) => void;
  /** closed before the end (the user can go on later: "המשך האימות") */
  onClose: () => void;
  /** Didit's own word on the result, the moment it finishes ("Approved", "Declined", "In Review"):
   *  a hint for the screen only, the database's answer (onResult) still decides */
  onHint?: (status: string | null) => void;
}) {
  const [phase, setPhase] = useState<Phase>('loading');
  const done = useRef(false);
  // the latest callbacks, so a parent re-render doesn't restart the listener (and the spinner)
  const cb = useRef({ onResult, onClose, onHint });
  cb.current = { onResult, onClose, onHint };

  useEffect(() => {
    if (!url) return;
    setPhase('loading'); done.current = false;
    const slow = setTimeout(() => setPhase(p => (p === 'loading' ? 'fallback' : p)), LOAD_MS);
    const onMsg = (e: MessageEvent) => {
      const a = readDiditMessage(e.origin, e.data);
      if (a === 'ready') { clearTimeout(slow); setPhase(p => (p === 'loading' ? 'ready' : p)); }
      else if (a === 'completed') {
        if (done.current) return;
        done.current = true; clearTimeout(slow);
        setPhase('checking');
        waitForIdentity().then(s => cb.current.onResult(s));
        cb.current.onHint?.(completedStatus(e.origin, e.data));
      }
      else if (a === 'camera') { clearTimeout(slow); setPhase('fallback'); }
      else if (a === 'closed' && !done.current) cb.current.onClose();
    };
    window.addEventListener('message', onMsg);
    return () => { clearTimeout(slow); window.removeEventListener('message', onMsg); };
  }, [url]);

  return (
    <Modal open={!!url} onClose={() => { if (phase !== 'checking') onClose(); }} className="modal didit-modal"
      labelledBy="diditTitle" locked={phase === 'checking'} closeButton={phase !== 'checking'}>
      <h2 id="diditTitle" className="sr-only">אימות זהות</h2>
      {url && phase !== 'fallback' && (
        <iframe className="didit-frame" src={embeddedUrl(url)} title="אימות זהות עם Didit"
          allow="camera; microphone; fullscreen; autoplay; clipboard-write" />
      )}
      {(phase === 'loading' || phase === 'checking') && (
        <div className="didit-over" role="status" aria-live="polite">
          <span className="didit-spin" aria-hidden="true" />
          <p>{phase === 'loading' ? 'פותחים את האימות…' : 'בודקים את התוצאה…'}</p>
        </div>
      )}
      {phase === 'fallback' && url && (
        <div className="didit-over didit-fb">
          <span className="id-done-ic" aria-hidden="true"><Icon name="shield" /></span>
          <p>האימות לא נפתח כאן. אפשר להמשיך אותו בדף של Didit, ונחזיר אותך לכאן בסוף.</p>
          <a className="btn-primary" href={url}>להמשך בדף של Didit</a>
        </div>
      )}
    </Modal>
  );
}
