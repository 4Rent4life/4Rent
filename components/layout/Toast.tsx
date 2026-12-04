'use client';
// The short message at the bottom of the screen (useStore().toast).
import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';

export function Toast() {
  const { toastMsg } = useStore();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!toastMsg) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 3800);
    return () => clearTimeout(t);
  }, [toastMsg]);
  return <div className={`toast${show ? ' show' : ''}`} role="status" aria-live="polite">{toastMsg?.text}</div>;
}
