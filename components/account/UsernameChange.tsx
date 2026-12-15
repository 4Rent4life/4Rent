'use client';
// /account/details: the username with "שינוי שם משתמש". Two steps like a password reset: the new
// name is checked and a 6-digit code goes to the account's email; the code makes it the new
// username (app/api/account/username). The username is private: others only see the first name.
import { useState, type FormEvent } from 'react';
import { CODE_RE, USER_RE, confirmUsernameChange, norm, requestUsernameChange } from '@/lib/account';
import { errorText } from '@/lib/errors';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

export function UsernameChange() {
  const s = useStore();
  const u = s.user!;
  const [step, setStep] = useState<'view' | 'name' | 'code'>('view');
  const [name, setName] = useState(''), [code, setCode] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const close = () => { setStep('view'); setName(''); setCode(''); setErr(''); };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const n = norm(name);
    if (!USER_RE.test(n)) return setErr('שם משתמש: בין 3 ל-20 תווים, אותיות באנגלית, ספרות, נקודה או קו תחתון');
    setBusy(true); setErr('');
    try { await requestUsernameChange(n); setStep('code'); }
    catch (x) { setErr(errorText(x)); }
    finally { setBusy(false); }
  };
  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!CODE_RE.test(code.trim())) return setErr('כתבו את הקוד שנשלח למייל');
    setBusy(true); setErr('');
    try { await confirmUsernameChange(name, code); await s.refreshUser(); close(); s.toast('שם המשתמש עודכן'); }
    catch (x) { setErr(errorText(x)); }
    finally { setBusy(false); }
  };

  if (step === 'view') return (
    <div className="uc">
      <dl className="acc-details uc-now"><div><dt>שם משתמש</dt><dd dir="ltr">{u.username}</dd></div></dl>
      <button type="button" className="btn-ghost uc-btn" onClick={() => setStep('name')}>שינוי שם משתמש</button>
    </div>
  );
  return (
    <form className="uc uc-form" noValidate onSubmit={step === 'name' ? send : confirm} aria-label="שינוי שם משתמש">
      {step === 'name' ? (
        <div className="f"><label htmlFor="ucName">שם משתמש חדש</label>
          <input id="ucName" dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={20} value={name}
            onChange={e => { setName(e.target.value); setErr(''); }} aria-invalid={!!err || undefined} aria-describedby="ucErr" />
          <p className="hint-sm">נשלח קוד אימות למייל {u.email}. נכנסים לחשבון עם השם החדש.</p></div>
      ) : (
        <div className="f"><label htmlFor="ucCode">הקוד שנשלח למייל</label>
          <input id="ucCode" className="code-input" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={10} value={code}
            onChange={e => { setCode(e.target.value); setErr(''); }} aria-invalid={!!err || undefined} aria-describedby="ucErr" />
          <p className="hint-sm">שם המשתמש החדש: <b dir="ltr">{norm(name)}</b></p></div>
      )}
      <div role="alert" id="ucErr">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      <div className="uc-actions">
        <button className="btn-primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'רגע…' : step === 'name' ? 'שליחת קוד למייל' : 'אישור והחלפה'}
        </button>
        <button type="button" className="btn-ghost" onClick={step === 'code' ? () => { setStep('name'); setCode(''); setErr(''); } : close}>
          {step === 'code' ? 'חזרה' : 'ביטול'}
        </button>
      </div>
    </form>
  );
}
