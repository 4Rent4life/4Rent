'use client';
// Sign-up: details, then the 6-digit code sent to the email.
import { useEffect, useState } from 'react';
import { CODE_RE, EMAIL_RE, PASS_RE, USER_RE, confirmEmail, digits, norm, resendCode, signUp, usernameFree } from '@/lib/account';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';
import { PASS_MSG, PasswordInput } from './PasswordInput';
import { GoogleButton } from './GoogleButton';
import { Turnstile, turnstileNeeded } from './Turnstile';
import { type StepProps } from './AuthDialogs';

const RESERVED = ['admin', 'support', '4rent', 'root'];

const USER_HINT = 'בין 3 ל-20 תווים: אותיות באנגלית, ספרות, נקודה או קו תחתון.';

export function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft] as const;
}

export function SignUp({ onDone }: StepProps) {
  const s = useStore();
  const [f, setF] = useState({ first: '', last: '', user: '', pass: '', email: '', phone: '' });
  const [terms, setTerms] = useState(false), [marketing, setMarketing] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState('');
  const [hint, setHint] = useState<{ text: string; tone: '' | 'good' | 'bad' }>({ text: USER_HINT, tone: '' });
  const [step, setStep] = useState<1 | 2>(1);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [ts, setTs] = useState(''), [again, setAgain] = useState(0);   // the "are you a person" token
  const [resendIn, setResendIn] = useCountdown();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => { setF(v => ({ ...v, [k]: e.target.value })); setErrs(x => (x[k] ? { ...x, [k]: '' } : x)); };

  // live username check
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const u = norm(f.user);
      if (!u) return setHint({ text: USER_HINT, tone: '' });
      if (!USER_RE.test(u)) return setHint({ text: 'רק אותיות באנגלית, ספרות, נקודה או קו תחתון, בין 3 ל-20 תווים.', tone: 'bad' });
      const free = RESERVED.includes(u) ? false : await usernameFree(u);
      if (!live) return;
      if (free === null) return setHint({ text: USER_HINT, tone: '' });
      setHint(free ? { text: `השם ${u} פנוי.`, tone: 'good' } : { text: `השם ${u} תפוס. נסו שם אחר.`, tone: 'bad' });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [f.user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert('');
    if (step === 1) {
      const u = norm(f.user), ph = digits(f.phone);
      const next: Record<string, string> = {};
      if (!f.first.trim()) next.first = 'כתבו שם פרטי';
      if (!f.last.trim()) next.last = 'כתבו שם משפחה';
      if (!USER_RE.test(u)) next.user = 'שם משתמש: בין 3 ל-20 תווים, אותיות באנגלית, ספרות, נקודה או קו תחתון';
      else if (RESERVED.includes(u) || hint.tone === 'bad') next.user = 'שם המשתמש תפוס. נסו שם אחר.';
      if (!PASS_RE.test(f.pass)) next.pass = PASS_MSG;
      if (!EMAIL_RE.test(f.email.trim())) next.email = 'כתבו כתובת מייל תקינה, למשל name@gmail.com';
      if (!/^05\d{8}$/.test(ph)) next.phone = 'כתבו מספר נייד ישראלי בן 10 ספרות, למשל 050-1234567';
      if (!terms) next.terms = 'כדי לפתוח חשבון צריך לאשר את התקנון';
      setErrs(next);
      if (next.user) setHint({ text: next.user, tone: 'bad' });
      const firstBad = ['first', 'last', 'user', 'pass', 'email', 'phone', 'terms'].find(k => next[k]);
      if (firstBad) { document.getElementById({ first: 'upFirst', last: 'upLast', user: 'upUser', pass: 'upPass', email: 'upEmail', phone: 'upPhone', terms: 'upTerms' }[firstBad]!)?.focus(); return; }
      setBusy(true);
      try {
        if (await usernameFree(u) === false) { setErrs({ user: 'שם המשתמש תפוס. נסו שם אחר.' }); document.getElementById('upUser')?.focus(); return; }
        if (turnstileNeeded && !ts) { setAlert('רק רגע, אנחנו מוודאים שאתם לא רובוט. נסו שוב בעוד כמה שניות.'); return; }
        await signUp({ first: f.first, last: f.last, username: u, email: f.email, phone: ph, password: f.pass, marketing }, ts);
        setStep(2); setCode(''); setResendIn(60);
        setTimeout(() => document.getElementById('upCode')?.focus(), 30);
      } catch (e2) { setAlert(errorText(e2)); setAgain(n => n + 1); }
      finally { setBusy(false); }
      return;
    }
    if (!CODE_RE.test(code.trim())) { setErrs({ code: 'הקוד צריך להיות 6 ספרות' }); document.getElementById('upCode')?.focus(); return; }
    setBusy(true);
    try { await confirmEmail(f.email, code); await onDone(`החשבון נוצר. ברוכים הבאים, ${f.first.trim()}!`); }
    catch (e2) { setErrs({ code: errorText(e2) }); }
    finally { setBusy(false); }
  };

  return (
    <form className="publish-form" role="tabpanel" noValidate onSubmit={submit}>
      {step === 1 ? (
        <div className="up-step">
          <h2 id="authTitle">פתיחת חשבון</h2>
          <GoogleButton label="הרשמה עם Google" or="או עם מייל" />
          <div className="f2">
            <div className="f"><label htmlFor="upFirst">שם פרטי</label><input id="upFirst" autoComplete="given-name" maxLength={40} autoFocus value={f.first} onChange={set('first')} aria-invalid={!!errs.first || undefined} /><p className="err" role="alert">{errs.first}</p></div>
            <div className="f"><label htmlFor="upLast">שם משפחה</label><input id="upLast" autoComplete="family-name" maxLength={40} value={f.last} onChange={set('last')} aria-invalid={!!errs.last || undefined} /><p className="err" role="alert">{errs.last}</p></div>
          </div>
          <div className="f"><label htmlFor="upUser">שם משתמש</label>
            <input id="upUser" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} dir="ltr" value={f.user} onChange={set('user')} aria-describedby="upUserHint" aria-invalid={!!errs.user || undefined} />
            <p className={`hint-sm user-hint ${hint.tone}`} id="upUserHint" aria-live="polite">{hint.text}</p></div>
          <div className="f"><label htmlFor="upPass">סיסמה</label>
            <PasswordInput id="upPass" value={f.pass} onChange={v => { setF(x => ({ ...x, pass: v })); setErrs(x => (x.pass ? { ...x, pass: '' } : x)); }} autoComplete="new-password" describedBy="upPassHint" invalid={!!errs.pass} />
            {errs.pass !== PASS_MSG && <p className="hint-sm" id="upPassHint">לפחות 8 תווים, עם אות אחת וספרה אחת לפחות.</p>}<p className="err" role="alert">{errs.pass}</p></div>
          <div className="f"><label htmlFor="upEmail">מייל</label>
            <input id="upEmail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} dir="ltr" value={f.email} onChange={set('email')} aria-describedby="upEmailHint" aria-invalid={!!errs.email || undefined} />
            <p className="hint-sm" id="upEmailHint">נשלח למייל קוד אימות בן 6 ספרות.</p><p className="err" role="alert">{errs.email}</p></div>
          <div className="f"><label htmlFor="upPhone">טלפון נייד</label>
            <input id="upPhone" type="tel" inputMode="tel" autoComplete="tel" placeholder="050-0000000" dir="ltr" value={f.phone} onChange={set('phone')} aria-describedby="upPhoneHint" aria-invalid={!!errs.phone || undefined} />
            <p className="hint-sm" id="upPhoneHint">נחשף לצד השני רק אחרי שריון הפריט, כדי לתאם איסוף.</p><p className="err" role="alert">{errs.phone}</p></div>
          <div className="f checks">
            <label className="check">
              <input id="upTerms" type="checkbox" checked={terms} onChange={e => { setTerms(e.target.checked); setErrs(x => ({ ...x, terms: '' })); }} aria-invalid={!!errs.terms || undefined} aria-describedby="upTermsErr" />
              <span>קראתי ואישרתי את <button type="button" className="link-btn" onClick={() => s.open('legal', 'terms')}>התקנון</button> ואת <button type="button" className="link-btn" onClick={() => s.open('legal', 'privacy')}>מדיניות הפרטיות</button></span>
            </label>
            <p className="err" id="upTermsErr" role="alert">{errs.terms}</p>
            <label className="check">
              <input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)} />
              <span>אשמח לקבל עדכונים והצעות מ-4Rent (לא חובה, אפשר להסיר בכל עת)</span>
            </label>
          </div>
          <Turnstile onToken={setTs} again={again} />
          <div role="alert">{alert && <p className="form-alert"><Icon name="x" />{alert}</p>}</div>
          <button className="btn-primary wide" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'שולחים…' : 'שליחת קוד אימות למייל'}</button>
        </div>
      ) : (
        <div className="up-step">
          <h2 id="authTitle">אימות כתובת המייל</h2>
          <p className="g-sub">שלחנו קוד בן 6 ספרות אל <bdi dir="ltr">{f.email.trim()}</bdi>. לא מוצאים? בדקו גם בתיקיית הספאם.</p>
          <div className="f"><label htmlFor="upCode">קוד מהמייל</label>
            <input id="upCode" inputMode="numeric" autoComplete="one-time-code" maxLength={10} dir="ltr" className="code-input" value={code} onChange={e => setCode(e.target.value)} aria-invalid={!!errs.code || undefined} />
            <p className="err" role="alert">{errs.code}</p></div>
          <button className="btn-primary wide" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'בודקים…' : 'יצירת החשבון'}</button>
          <div className="auth-links">
            <button type="button" className="link-btn" onClick={() => { setStep(1); setErrs({}); }}>שינוי הפרטים</button>
            <button type="button" className="link-btn" disabled={resendIn > 0} onClick={async () => {
              try { await resendCode(f.email); setResendIn(60); s.toast('שלחנו קוד חדש'); } catch (e2) { setErrs({ code: errorText(e2) }); }
            }}>{resendIn > 0 ? `שליחה מחדש (${resendIn})` : 'שליחה מחדש'}</button>
          </div>
        </div>
      )}
    </form>
  );
}
