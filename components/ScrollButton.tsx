'use client';
import { useEffect, useState } from 'react';
import { Icon } from './Icon';

// Arrow button for a horizontal list. RTL: "next" (dir 1) scrolls left.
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
  return (
    <button type="button" className={`scroll-btn ${className}`} aria-label={label} disabled={disabled}
      style={hideWhenDisabled && disabled ? { visibility: 'hidden' } : undefined}
      onClick={() => {
        const el = document.getElementById(target);
        if (!el) return;
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollBy({ left: -dir * el.clientWidth * 0.85, behavior: reduced ? 'auto' : 'smooth' });
      }}>
      <Icon name={dir === 1 ? 'chev-l' : 'chev-r'} />
    </button>
  );
}
