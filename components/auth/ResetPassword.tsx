'use client';
// Forgot password: email → code to the account's email → new password.
import { useState } from 'react';
import { CODE_RE, EMAIL_RE, PASS_RE, finishReset, norm, requestReset } from '@/lib/account';
import { useStore } from '@/lib/store';
import { errorText } from '@/lib/errors';
import { useCountdown } from './SignUp';
import { PASS_MSG, PasswordInput } from './PasswordInput';
import { type StepProps } from './AuthDialogs';
import { Turnstile, turnstileNeeded } from './Turnstile';

export function Reset({ onDone, go }: StepProps) {
  const s = useStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [u, setU] = useState(''), [code, setCode] = useState(''), [p, setP] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useCountdown();
  const [ts, setTs] = useState(''), [again, setAgain] = useState(0);   // the "are you a person" token
  return (
    <form className="publish-form" noValidate onSubmit={async e => {
      e.preventDefault();
      if (step === 1) {
        if (!norm(u)) { setErrs({ user: 'כתבו את כתובת המייל' }); return; }
        if (!EMAIL_RE.test(norm(u))) { setErrs({ user: 'כתבו כתובת מייל תקינה, למשל name@gmail.com' }); return; }
        if (turnstileNeeded && !ts) { setErrs({ user: 'רק רגע, אנחנו מוודאים שאתם לא רובוט. נסו שוב בעוד כמה שניות.' }); return; }
        setBusy(true);
        try { await requestReset(u, ts); } catch { /* same answer either way */ }
        setBusy(false); setAgain(n => n + 1);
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
          <p className="g-sub">נשלח קוד למייל של החשבון.</p>
          <div className="f"><label htmlFor="rsUser">מייל</label>
            <input id="rsUser" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} dir="ltr" autoFocus value={u} onChange={e => setU(e.target.value)} />
            <p className="err" role="alert">{errs.user}</p></div>
          <button className="btn-primary wide" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'שולחים…' : 'שליחת קוד'}</button>
        </div>
      ) : (
        <div className="up-step">
          <h2 id="authTitle">סיסמה חדשה</h2>
          {/* identical whether or not there is an account, so it can't be used to find out who has one */}
          <p className="g-sub">אם יש חשבון עם המייל <bdi dir="ltr">{norm(u)}</bdi>, שלחנו אליו קוד. המייל מגיע בדרך כלל תוך דקה. לא מוצאים? בדקו גם בתיקיית הספאם.</p>
          <div className="f"><label htmlFor="rsCode">קוד מהמייל</label>
            <input id="rsCode" inputMode="numeric" autoComplete="one-time-code" maxLength={10} dir="ltr" className="code-input" value={code} onChange={e => setCode(e.target.value)} />
            <p className="err" role="alert">{errs.code}</p></div>
          <div className="f"><label htmlFor="rsPass">סיסמה חדשה</label>
            <PasswordInput id="rsPass" value={p} onChange={setP} autoComplete="new-password" />
            {errs.pass !== PASS_MSG && <p className="hint-sm">לפחות 8 תווים, עם אות אחת וספרה אחת לפחות.</p>}<p className="err" role="alert">{errs.pass}</p></div>
          <button className="btn-primary wide" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'שומרים…' : 'שמירת הסיסמה'}</button>
          <div className="auth-links">
            <button type="button" className="link-btn" onClick={() => { setStep(1); setErrs({}); setCode(''); }}>מייל אחר</button>
            <button type="button" className="link-btn" disabled={resendIn > 0} onClick={async () => {
              try { await requestReset(u, ts); } catch { /* same answer either way */ }
              setAgain(n => n + 1); setResendIn(60); setCode(''); s.toast('אם יש חשבון עם המייל הזה, שלחנו קוד חדש');
            }}>{resendIn > 0 ? `שליחה מחדש (${resendIn})` : 'לא קיבלתי, שליחה מחדש'}</button>
          </div>
        </div>
      )}
      <Turnstile onToken={setTs} again={again} />
      <div className="auth-links"><button type="button" className="link-btn" onClick={() => go('in')}>חזרה לכניסה</button></div>
    </form>
  );
}
