'use client';
// "הזהות אומתה בהצלחה": a short popup on the page the user came back to after Didit approved
// them. /verify/done leaves a note in sessionStorage and sends them back; this shows it once.
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

export const VERIFIED_NOTE = '4rent:identity-verified';

export function VerifiedDialog() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(VERIFIED_NOTE)) { sessionStorage.removeItem(VERIFIED_NOTE); setOpen(true); }
    } catch { /* storage blocked: no popup, nothing else changes */ }
  }, [path]);
  return (
    <Modal open={open} onClose={() => setOpen(false)} className="modal modal-sm" labelledBy="idOkTitle" closeButton={false}>
      <div className="gate id-gate" aria-live="polite">
        <span className="gate-ic id-gate-ic"><Icon name="check" /></span>
        <h2 id="idOkTitle">הזהות אומתה בהצלחה</h2>
        <p>מעכשיו אפשר לשכור ולהשכיר באתר. לא נבקש את זה שוב.</p>
        <div className="gate-actions">
          <button className="btn-primary" type="button" onClick={() => setOpen(false)} data-autofocus>מעולה, להמשיך</button>
        </div>
      </div>
    </Modal>
  );
}
