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
        <svg viewBox="0 0 24 24" style={{ width: 20, height: 20 }}><polygon points="2,12.97 4.28,10.69 9.1,15.25 19.58,3.9 22,6.18 9.1,20.07" /></svg>
      </span>
      <span className="hd-tick-txt">{children}{hint && <small>{hint}</small>}</span>
    </label>
  );
}
