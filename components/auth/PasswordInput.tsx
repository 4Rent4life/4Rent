'use client';
// A password field with a show / hide button.
import { useState } from 'react';

export const PASS_MSG = 'הסיסמה צריכה לפחות 8 תווים, עם אות אחת וספרה אחת';

export function PasswordInput({ id, value, onChange, autoComplete, describedBy, invalid }: {
  id: string; value: string; onChange: (v: string) => void; autoComplete: string; describedBy?: string; invalid?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw">
      <input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} dir="ltr" value={value}
        aria-describedby={describedBy} aria-invalid={invalid || undefined} onChange={e => onChange(e.target.value)} />
      <button type="button" className="pw-toggle" aria-pressed={show} onClick={() => setShow(v => !v)}>{show ? 'הסתרה' : 'הצגה'}</button>
    </div>
  );
}
