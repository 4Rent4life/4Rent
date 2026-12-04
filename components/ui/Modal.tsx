'use client';
// The frame every dialog uses: a native <dialog> with a close button, Esc and the backdrop
// to close, and `locked` for a dialog that must not close (finish sign-up).
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

// Native <dialog> as a React component: real modal (focus trap, Esc, top layer),
// light-dismiss on the backdrop, and an optional close button.
export function Modal({ open, onClose, className = 'modal', labelledBy, describedBy, children, closeButton = true, locked = false }: {
  open: boolean; onClose: () => void; className?: string; labelledBy?: string; describedBy?: string;
  children: ReactNode; closeButton?: boolean;
  /** Esc and the backdrop do not close it (a step that must be finished) */
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const d = ref.current;
    if (!d || !locked) return;
    const stop = (e: Event) => e.preventDefault();
    // some browsers close anyway on a second Esc: open it again while it should stay open
    const back = () => { if (openRef.current && !d.open) d.showModal(); };
    d.addEventListener('cancel', stop);
    d.addEventListener('close', back);
    return () => { d.removeEventListener('cancel', stop); d.removeEventListener('close', back); };
  }, [locked]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // start on the title when it asks for it, so no button or tab opens with a focus ring
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    }
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onNativeClose = () => onClose();
    d.addEventListener('close', onNativeClose);
    return () => d.removeEventListener('close', onNativeClose);
  }, [onClose]);
  return (
    <dialog ref={ref} className={className} aria-labelledby={labelledBy} aria-describedby={describedBy}
      onClick={e => { if (!locked && e.target === e.currentTarget) onClose(); }}>
      {open && (
        <>
          {closeButton && (
            <div className="modal-close-form">
              <button type="button" className="icon-btn modal-x" aria-label="סגירה" onClick={onClose}><Icon name="x" /></button>
            </div>
          )}
          {children}
        </>
      )}
    </dialog>
  );
}
