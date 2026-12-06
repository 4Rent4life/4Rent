'use client';
// Forgot password: username → code to the account's email → new password.
import { useState } from 'react';
import { CODE_RE, PASS_RE, USER_RE, finishReset, norm, requestReset } from '@/lib/account';
import { useStore } from '@/lib/store';
import { errorText } from '@/lib/errors';
import { useCountdown } from './SignUp';
import { PASS_MSG, PasswordInput } from './PasswordInput';
import { type StepProps } from './AuthDialogs';

export function Reset({ onDone, go }: StepProps) {
  const s = useStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [u, setU] = useState(''), [code, setCode] = useState(''), [p, setP] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useCountdown();
  return (
    <form className="publish-form" noValidate onSubmit={async e => {
      e.preventDefault();
      if (step === 1) {
        if (!norm(u)) { setErrs({ user: 'כתבו את שם המשתמש' }); return; }
        if (!USER_RE.test(norm(u))) { setErrs({ user: 'שם משתמש: אותיות באנגלית, ספרות, נקודה או קו תחתון' }); return; }
        setBusy(true);
        try { await requestReset(u); } catch { /* same answer either way */ }
        setBusy(false);
        setErrs({}); setStep(2); setResendIn(60); setTimeout(() => document.getElementById('rsCode')?.focus(), 30);
        return;
      }
      const next: Record<string, string> = {};
      if (!CODE_RE.test(code.trim())) next.code = 'הקוד צריך להיות 6 ספרות';
      if (!PASS_RE.test(p)) next.pass = PASS_MSG;
      setErrs(next);
      if (Object.keys(next).length) return;
      setBusy(true);
      try { await finishReset(u, code, p); await onDone('הסיסמה עודכנה והתחברת'); }
      catch (e2) { setErrs({ code: errorText(e2) }); }
      finally { setBusy(false); }
    }}>
      {step === 1 ? (
        <div className="up-step">
          <h2 id="authTitle">איפוס סיסמה</h2>
          <p className="g-sub">נשלח קוד למייל שמחובר לחשבון.</p>
          <div className="f"><label htmlFor="rsUser">שם משתמש</label>
            <input id="rsUser" autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" autoFocus value={u} onChange={e => setU(e.target.value)} />
            <p className="err" role="alert">{errs.user}</p></div>
          <button className="btn-primary wide" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'שולחים…' : 'שליחת קוד'}</button>
        </div>
      ) : (
        <div className="up-step">
          <h2 id="authTitle">סיסמה חדשה</h2>
          {/* identical whether or not the username exists, so it can't be used to probe usernames */}
          <p className="g-sub">אם שם המשתמש <bdi dir="ltr">{norm(u)}</bdi> קיים, שלחנו קוד למייל שמחובר אליו. המייל מגיע בדרך כלל תוך דקה. לא מוצאים? בדקו גם בתיקיית הספאם.</p>
          <div className="f"><label htmlFor="rsCode">קוד מהמייל</label>
            <input id="rsCode" inputMode="numeric" autoComplete="one-time-code" maxLength={10} dir="ltr" className="code-input" value={code} onChange={e => setCode(e.target.value)} />
            <p className="err" role="alert">{errs.code}</p></div>
          <div className="f"><label htmlFor="rsPass">סיסמה חדשה</label>
            <PasswordInput id="rsPass" value={p} onChange={setP} autoComplete="new-password" />
            {errs.pass !== PASS_MSG && <p className="hint-sm">לפחות 8 תווים, עם אות אחת וספרה אחת לפחות.</p>}<p className="err" role="alert">{errs.pass}</p></div>
          <button className="btn-primary wide" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'שומרים…' : 'שמירת הסיסמה'}</button>
          <div className="auth-links">
            <button type="button" className="link-btn" onClick={() => { setStep(1); setErrs({}); setCode(''); }}>שם משתמש אחר</button>
            <button type="button" className="link-btn" disabled={resendIn > 0} onClick={async () => {
              try { await requestReset(u); } catch { /* same answer either way */ }
              setResendIn(60); setCode(''); s.toast('אם שם המשתמש קיים, שלחנו קוד חדש');
            }}>{resendIn > 0 ? `שליחה מחדש (${resendIn})` : 'לא קיבלתי, שליחה מחדש'}</button>
          </div>
        </div>
      )}
      <div className="auth-links"><button type="button" className="link-btn" onClick={() => go('in')}>חזרה לכניסה</button></div>
    </form>
  );
}
