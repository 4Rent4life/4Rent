'use client';
// The arrow buttons that scroll a carousel sideways.
import { useEffect, useState } from 'react';
import { Icon } from './Icon';

// Arrow button for a horizontal list. RTL: "next" (dir 1) scrolls left.
// Each click moves by a whole number of items, k, where k is the largest number
// that divides the list's item count and still fits on screen. In an endless
// row this makes the cycle exact: after count/k clicks the first item is back
// at the start edge, in the same place it began.
export function ScrollButton({ target, dir, label, className = '', hideWhenDisabled }: {
  target: string; dir: 1 | -1; label: string; className?: string; hideWhenDisabled?: boolean;
}) {
  const [disabled, setDisabled] = useState(true);
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth, pos = Math.abs(el.scrollLeft);
      setDisabled(max < 4 || (dir === 1 ? pos >= max - 4 : pos <= 4));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', update); window.removeEventListener('resize', update); ro.disconnect(); };
  }, [target, dir]);

  const step = () => {
    const el = document.getElementById(target);
    if (!el) return;
    const behavior: ScrollBehavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    const sign = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    const items = Array.from(el.children).filter((c): c is HTMLElement => c.tagName === 'LI');
    if (items.length < 2) { el.scrollBy({ left: sign * dir * el.clientWidth * 0.85, behavior }); return; }
    const pitch = Math.abs(items[1].getBoundingClientRect().left - items[0].getBoundingClientRect().left);   // item + gap
    if (!pitch) return;
    const count = items.filter(li => !li.hasAttribute('aria-hidden')).length || items.length;
    const visible = Math.max(1, Math.floor((el.clientWidth + 2) / pitch));
    let k = 1;
    for (let d = Math.min(visible, count); d >= 1; d--) if (count % d === 0) { k = d; break; }
    const at = Math.round(Math.abs(el.scrollLeft) / pitch);          // the item now at the start edge
    el.scrollTo({ left: sign * (at + dir * k) * pitch, behavior });
  };

  return (
    <button type="button" className={`scroll-btn ${className}`} aria-label={label} disabled={disabled}
      style={hideWhenDisabled && disabled ? { visibility: 'hidden' } : undefined} onClick={step}>
      <Icon name={dir === 1 ? 'chev-l' : 'chev-r'} />
    </button>
  );
}
