'use client';
// A calm "are you sure?" for actions the other side will feel (decline, cancel).
import { Icon } from './Icon';
import { Modal } from './Modal';

export type Confirm = { title: string; text: string; ok: string; cancel?: string; danger?: boolean; run: () => void | Promise<void> };

export function ConfirmDialog({ c, onClose }: { c: Confirm | null; onClose: () => void }) {
  return (
    <Modal open={!!c} onClose={onClose} className="modal modal-sm" labelledBy="cfTitle" describedBy="cfText" closeButton={false}>
      {c && (
        <div className="gate">
          <span className={`gate-ic${c.danger ? ' danger' : ''}`}><Icon name={c.danger ? 'x' : 'help'} /></span>
          <h2 id="cfTitle">{c.title}</h2>
          <p id="cfText">{c.text}</p>
          {c.danger ? (
            // risky: going back is the big, coloured button; doing it is a quiet link under it
            <div className="gate-actions stack">
              <button type="button" className="btn-primary wide" autoFocus onClick={onClose}>{c.cancel ?? 'חזרה'}</button>
              <button type="button" className="gate-risky" onClick={async () => { onClose(); await c.run(); }}>{c.ok}</button>
            </div>
          ) : (
            <div className="gate-actions">
              <button type="button" className="btn-primary" onClick={async () => { onClose(); await c.run(); }}>{c.ok}</button>
              <button type="button" className="btn-ghost" autoFocus onClick={onClose}>{c.cancel ?? 'חזרה'}</button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
