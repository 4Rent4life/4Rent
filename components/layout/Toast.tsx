'use client';
// The short message at the bottom of the screen (useStore().toast): one line, a small icon
// that says what kind of message it is (done / saved to favourites / something failed).
import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

const ICON = { ok: 'check', fav: 'heart', err: 'x' } as const;

export function Toast() {
  const { toastMsg } = useStore();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!toastMsg) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);
  const kind = toastMsg?.kind ?? 'ok';
  return (
    <div className={`toast ${kind}${show ? ' show' : ''}`} role="status" aria-live="polite">
      {toastMsg && <><span className="toast-ic"><Icon name={ICON[kind]} /></span><span className="toast-txt" title={toastMsg.text}>{toastMsg.text}</span></>}
    </div>
  );
}
