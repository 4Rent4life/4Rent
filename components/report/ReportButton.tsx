'use client';
// A quiet "דיווח" link and its dialog: pick a reason, add a line if you want, send. Used on the
// item page, a profile and a booking. Signed-out visitors are asked to sign in first.
import { useState } from 'react';
import { REPORT_REASONS, sendReport, type ReportReason, type ReportTarget } from '@/lib/report';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

export function ReportButton({ type, target, label, subject }: { type: ReportTarget; target: string; label: string; subject: string }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);

  const close = () => { if (busy) return; setOpen(false); setSent(false); setReason(''); setDetails(''); setErr(''); };
  const send = async () => {
    if (!reason) { setErr('בחרו סיבה לדיווח.'); return; }
    setBusy(true); setErr('');
    try { await sendReport(type, target, reason, details); setSent(true); }
    catch (e) { setErr(e instanceof Error ? e.message : 'לא הצלחנו לשלוח את הדיווח. נסו שוב בעוד רגע.'); }
    finally { setBusy(false); }
  };

  return (
    <>
      <button type="button" className="rp-link" onClick={() => (s.user ? setOpen(true) : s.open('auth', 'in'))}>{label}</button>
      <Modal open={open} onClose={close} className="modal modal-sm" labelledBy="rpTitle">
        {sent ? (
          <div className="modal-body rp-done" aria-live="polite">
            <span className="req-done-ic" aria-hidden="true"><Icon name="check" /></span>
            <h2 id="rpTitle">קיבלנו.</h2>
            <p>נבדוק ונחזור אליכם תוך 24 שעות.</p>
            <button type="button" className="btn-primary wide" onClick={close}>סגירה</button>
          </div>
        ) : (
          <div className="modal-body publish-form">
            <h2 id="rpTitle">דיווח על {subject}</h2>
            <fieldset className="rp-reasons">
              <legend className="hint-sm">מה הבעיה?</legend>
              {REPORT_REASONS.map(r => (
                <label key={r.id} className="rp-opt"><input type="radio" name="rpReason" checked={reason === r.id} onChange={() => { setReason(r.id); setErr(''); }} />{r.label}</label>
              ))}
            </fieldset>
            <div className="f"><label htmlFor="rpDetails">פרטים <span className="opt">(לא חובה)</span></label>
              <textarea id="rpDetails" rows={3} maxLength={500} value={details} onChange={e => setDetails(e.target.value)} /></div>
            <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
            <button type="button" className="btn-primary wide" onClick={send} disabled={busy} aria-busy={busy}>{busy ? 'שולחים…' : 'שליחת הדיווח'}</button>
          </div>
        )}
      </Modal>
    </>
  );
}
