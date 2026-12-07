'use client';
// A small badge that explains itself when tapped (for example "מאומת" on a listing card). It sits
// inside clickable cards, so tapping it never opens the card; tapping elsewhere or Escape closes it.
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

export function InfoBadge({ className, icon, label, info }: { className: string; icon: string; label: string; info: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span className="ib" ref={box}>
      <button type="button" className={`${className} ib-btn`} aria-expanded={open}
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }} onKeyDown={e => e.stopPropagation()}>
        <Icon name={icon} />{label}
      </button>
      {open && <span className="ib-pop" role="status">{info}</span>}
    </span>
  );
}
