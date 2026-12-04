'use client';
// "יש להתחבר קודם": shown when a signed-out visitor does something that needs an account.
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

export function GateDialog() {
  const s = useStore();
  return (
    <Modal open={!!s.dialogs.gate} onClose={() => s.open('gate', null)} className="modal modal-sm" labelledBy="gateTitle" describedBy="gateText" closeButton={false}>
      <div className="gate">
        <span className="gate-ic"><Icon name="lock" /></span>
        <h2 id="gateTitle">יש להתחבר קודם</h2>
        <p id="gateText">{s.dialogs.gate}</p>
        <div className="gate-actions">
          <button className="btn-primary" type="button" onClick={() => { s.open('gate', null); s.open('auth', 'in'); }}>התחברות</button>
          <button className="btn-ghost" type="button" onClick={() => s.open('gate', null)}>לא עכשיו</button>
        </div>
        <p className="gate-signup">עוד אין לכם חשבון? <button type="button" className="link-btn" onClick={() => { s.open('gate', null); s.open('auth', 'up'); }}>להרשמה</button></p>
      </div>
    </Modal>
  );
}
