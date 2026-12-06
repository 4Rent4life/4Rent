'use client';
// One big tappable checkbox row (the whole row is the target), used by the handover checklist,
// the "I chose not to photograph" waiver and the rental terms.
import type { ReactNode } from 'react';

export function Tick({ checked, onChange, children, hint, disabled, tone }: {
  checked: boolean; onChange: (v: boolean) => void; children: ReactNode; hint?: ReactNode; disabled?: boolean;
  tone?: 'warn';   // the waiver: a quieter amber row, so it never looks like the normal way
}) {
  return (
    <label className={`hd-tick${checked ? ' on' : ''}${tone ? ` ${tone}` : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      <span className="hd-tick-box" aria-hidden="true">
        <svg viewBox="0 0 24 24" style={{ width: 18, height: 18 }}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </span>
      <span className="hd-tick-txt">{children}{hint && <small>{hint}</small>}</span>
    </label>
  );
}
