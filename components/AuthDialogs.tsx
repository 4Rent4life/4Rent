'use client';
// Sign up / sign in / reset with real accounts (Supabase Auth, see lib/account.ts).
// Username 3–20 of a-z 0-9 _ . (not case-sensitive), password 8+ with a letter
// and a digit, email verified by a 6-digit code. Sign-in is username + password.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  CODE_RE, EMAIL_RE, PASS_RE, USER_RE, confirmEmail, digits, finishReset, fmtPhone, norm,
  requestReset, resendCode, signIn, signUp, usernameFree,
} from '@/lib/account';
import { useStore, type AuthView } from '@/lib/store';
import { Icon } from './Icon';
import { Modal } from './Modal';

const RESERVED = ['admin', 'support', '4rent', 'root'];
const USER_HINT = '3–20 תווים: אותיות באנגלית, ספרות, נקודה או קו תחתון.';
const PASS_MSG = 'הסיסמה צריכה לפחות 8 תווים, עם אות אחת וספרה אחת';
const msg = (e: unknown) => (e instanceof Error ? e.message : 'משהו השתבש. נסו שוב.');

function PasswordInput({ id, value, onChange, autoComplete, describedBy, invalid }: {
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

function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft] as const;
}

export function GateDialog() {
  const s = useStore();
  return (
    <Modal open={!!s.dialogs.gate} onClose={() => s.open('gate', null)} className="modal modal-sm" labelledBy="gateTitle" describedBy="gateText" closeButton={false}>
      <div className="gate">
        <span className="gate-ic"><Icon name="lock" /></span>
        <h2 id="gateTitle">יש להתחבר קודם</h2>
        <p id="gateText">{s.dialogs.gate}</p>
        <div className="gate-actions">
          <button className="btn-primary" type="button" onClick={() => { s.open('gate', null); s.open('auth', 'in'); }}>התחברות</button>
          <button className="btn-ghost" type="button" onClick={() => s.open('gate', null)}>לא עכשיו</button>
        </div>
        <p className="gate-signup">עוד אין לכם חשבון? <button type="button" className="link-btn" onClick={() => { s.open('gate', null); s.open('auth', 'up'); }}>להרשמה</button></p>
      </div>
    </Modal>
  );
}

// Square-crop and shrink a photo to 256×256 JPEG before it is uploaded (avatars bucket).
async function toAvatar(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight), size = 256;
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}

function AvatarPicker() {
  const s = useStore();
  const u = s.user!;
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return setErr('אפשר להעלות רק תמונה (JPG, PNG או WEBP)');
    if (f.size > 8 * 1024 * 1024) return setErr('התמונה גדולה מדי. עד 8MB');
    let photo: Blob;
    try { photo = await toAvatar(f); } catch { return setErr('לא הצלחנו לקרוא את התמונה. נסו קובץ אחר'); }
    setBusy(true);
    try { await s.setAvatar(photo); setErr(''); s.toast('תמונת הפרופיל עודכנה'); }
    catch (e) { setErr(msg(e)); }
    finally { setBusy(false); }
  };
  const drop = async () => {
    setBusy(true);
    try { await s.setAvatar(undefined); setErr(''); s.toast('תמונת הפרופיל הוסרה'); }
    catch (e) { setErr(msg(e)); }
    finally { setBusy(false); }
  };
  return (
    <div className="avatar-picker">
      {u.avatar
        // eslint-disable-next-line @next/next/no-img-element
        ? <img className="avatar-lg" src={u.avatar} alt="תמונת הפרופיל שלך" />
        : <span className="avatar-lg avatar-empty" aria-hidden="true">{u.first.slice(0, 1)}</span>}
      <div className="avatar-actions">
        <b>תמונת פרופיל</b>
        <span className="hint-sm">לא חובה. כולם יראו אותה לצד השם שלכם, במודעות ובפרופיל.</span>
        <div className="avatar-btns">
          <button type="button" className="btn-ghost sm" disabled={busy} aria-busy={busy} onClick={() => input.current?.click()}>{busy ? 'מעלים…' : u.avatar ? 'החלפת תמונה' : 'הוספת תמונה'}</button>
          {u.avatar && <button type="button" className="link-btn" disabled={busy} onClick={drop}>הסרה</button>}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        <p className="err" role="alert">{err}</p>
      </div>
    </div>
  );
}

export function AccountDialog() {
  const s = useStore();
  const u = s.user;
  return (
    <Modal open={s.dialogs.account && !!u} onClose={() => s.open('account', false)} className="modal modal-sm" labelledBy="accTitle">
      {u && (
        <div className="modal-body publish-form">
          <h2 id="accTitle">החשבון שלי</h2>
          <AvatarPicker />
          <Link href="/bookings" className="inbox-link" onClick={() => s.open('account', false)}>
            <span className="note-ic"><Icon name="chat" /></span>
            <span><b>ההזמנות שלי</b><small>{s.chatUnread ? `${s.chatUnread} הודעות שלא נקראו` : 'בקשות, אישורים וצ\'אט'}</small></span>
            {s.chatUnread > 0 && <span className="pill-count" aria-hidden="true">{s.chatUnread}</span>}
            <Icon name="chev-l" className="go" />
          </Link>
          <dl className="acc-details">
            <div><dt>שם</dt><dd>{u.first} {u.last}</dd></div>
            <div><dt>שם משתמש</dt><dd dir="ltr">{u.username}</dd></div>
            <div><dt>מייל</dt><dd dir="ltr">{u.email}</dd></div>
            {u.phone && <div><dt>טלפון</dt><dd dir="ltr">{fmtPhone(u.phone)}</dd></div>}
          </dl>
          <button className="btn-ghost wide-ghost" type="button"
            onClick={async () => { await s.logout(); s.open('account', false); s.toast('התנתקת מהחשבון'); }}>
            <Icon name="logout" />התנתקות
          </button>
        </div>
      )}
    </Modal>
  );
}

export function AuthDialog() {
  const s = useStore();
  const view = s.dialogs.auth;
  const setView = (v: AuthView) => s.open('auth', v);
  const close = () => s.open('auth', null);
  const signedIn = async (message: string) => {
    await s.refreshUser();
    close(); s.toast(message); s.runPending();
  };
  return (
    <Modal open={!!view} onClose={close} className="modal modal-sm" labelledBy="authTitle">
      <div className="auth">
        {view !== 'reset' && (
          <div className="auth-tabs" role="tablist" aria-label="כניסה או הרשמה"
            onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setView(view === 'in' ? 'up' : 'in'); }}>
            <button type="button" role="tab" aria-selected={view === 'in'} tabIndex={view === 'in' ? 0 : -1} onClick={() => setView('in')}>כניסה</button>
            <button type="button" role="tab" aria-selected={view === 'up'} tabIndex={view === 'up' ? 0 : -1} onClick={() => setView('up')}>הרשמה</button>
          </div>
        )}
        {view === 'in' && <SignIn onDone={signedIn} go={setView} />}
        {view === 'up' && <SignUp onDone={signedIn} go={setView} />}
        {view === 'reset' && <Reset onDone={signedIn} go={setView} />}
      </div>
    </Modal>
  );
}

type StepProps = { onDone: (msg: string) => Promise<void>; go: (v: AuthView) => void };

function SignIn({ onDone, go }: StepProps) {
  const [u, setU] = useState(''), [p, setP] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [keep, setKeep] = useState(true);
  return (
    <form className="publish-form" role="tabpanel" noValidate onSubmit={async e => {
      e.preventDefault();
      if (!norm(u) || !p) { setErr('כתבו שם משתמש וסיסמה'); return; }
      setBusy(true);
      try { await signIn(u, p, keep); await onDone('התחברת בהצלחה'); }
      catch (e2) { setErr(msg(e2)); }        // keep both fields so a typo is easy to fix
      finally { setBusy(false); }
    }}>
      <h2 id="authTitle">כניסה לחשבון</h2>
      <div className="f"><label htmlFor="inUser">שם משתמש</label>
        <input id="inUser" autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" autoFocus value={u} onChange={e => { setU(e.target.value); setErr(''); }} aria-invalid={!!err || undefined} /></div>
      <div className="f"><label htmlFor="inPass">סיסמה</label>
        <PasswordInput id="inPass" value={p} onChange={v => { setP(v); setErr(''); }} autoComplete="current-password" invalid={!!err} /></div>
      <div className="signin-row">
        <label className="remember">
          <input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />
          <span className="remember-box" aria-hidden="true">
            <svg viewBox="0 0 24 24" style={{ width: 14, height: 14 }}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </span>
          <span>השאר אותי מחובר</span>
        </label>
        <button type="button" className="link-btn" onClick={() => go('reset')}>שכחתי סיסמה</button>
      </div>
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      <button className="btn-primary wide" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'מתחברים…' : 'כניסה'}</button>
    </form>
  );
}

function SignUp({ onDone }: StepProps) {
  const s = useStore();
  const [f, setF] = useState({ first: '', last: '', user: '', pass: '', email: '', phone: '' });
  const [terms, setTerms] = useState(false), [marketing, setMarketing] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState('');
  const [hint, setHint] = useState<{ text: string; tone: '' | 'good' | 'bad' }>({ text: USER_HINT, tone: '' });
  const [step, setStep] = useState<1 | 2>(1);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useCountdown();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(v => ({ ...v, [k]: e.target.value }));

  // live username check
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const u = norm(f.user);
      if (!u) return setHint({ text: USER_HINT, tone: '' });
      if (!USER_RE.test(u)) return setHint({ text: 'רק אותיות באנגלית, ספרות, נקודה או קו תחתון, 3–20 תווים.', tone: 'bad' });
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
      if (!USER_RE.test(u)) next.user = 'שם משתמש: 3–20 תווים, אותיות באנגלית, ספרות, נקודה או קו תחתון';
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
        await signUp({ first: f.first, last: f.last, username: u, email: f.email, phone: ph, password: f.pass, marketing });
        setStep(2); setCode(''); setResendIn(60);
        setTimeout(() => document.getElementById('upCode')?.focus(), 30);
      } catch (e2) { setAlert(msg(e2)); }
      finally { setBusy(false); }
      return;
    }
    if (!CODE_RE.test(code.trim())) { setErrs({ code: 'הקוד צריך להיות 6 ספרות' }); document.getElementById('upCode')?.focus(); return; }
    setBusy(true);
    try { await confirmEmail(f.email, code); await onDone(`החשבון נוצר. ברוכים הבאים, ${f.first.trim()}!`); }
    catch (e2) { setErrs({ code: msg(e2) }); }
    finally { setBusy(false); }
  };

  return (
    <form className="publish-form" role="tabpanel" noValidate onSubmit={submit}>
      {step === 1 ? (
        <div className="up-step">
          <h2 id="authTitle">פתיחת חשבון</h2>
          <div className="f2">
            <div className="f"><label htmlFor="upFirst">שם פרטי</label><input id="upFirst" autoComplete="given-name" maxLength={40} autoFocus value={f.first} onChange={set('first')} aria-invalid={!!errs.first || undefined} /><p className="err" role="alert">{errs.first}</p></div>
            <div className="f"><label htmlFor="upLast">שם משפחה</label><input id="upLast" autoComplete="family-name" maxLength={40} value={f.last} onChange={set('last')} aria-invalid={!!errs.last || undefined} /><p className="err" role="alert">{errs.last}</p></div>
          </div>
          <div className="f"><label htmlFor="upUser">שם משתמש</label>
            <input id="upUser" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} dir="ltr" value={f.user} onChange={set('user')} aria-describedby="upUserHint" aria-invalid={!!errs.user || undefined} />
            <p className={`hint-sm user-hint ${hint.tone}`} id="upUserHint" aria-live="polite">{hint.text}</p></div>
          <div className="f"><label htmlFor="upPass">סיסמה</label>
            <PasswordInput id="upPass" value={f.pass} onChange={v => setF(x => ({ ...x, pass: v }))} autoComplete="new-password" describedBy="upPassHint" invalid={!!errs.pass} />
            <p className="hint-sm" id="upPassHint">לפחות 8 תווים, עם אות אחת וספרה אחת לפחות.</p><p className="err" role="alert">{errs.pass}</p></div>
          <div className="f"><label htmlFor="upEmail">מייל</label>
            <input id="upEmail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} dir="ltr" value={f.email} onChange={set('email')} aria-describedby="upEmailHint" aria-invalid={!!errs.email || undefined} />
            <p className="hint-sm" id="upEmailHint">נשלח למייל קוד אימות בן 6 ספרות.</p><p className="err" role="alert">{errs.email}</p></div>
          <div className="f"><label htmlFor="upPhone">טלפון נייד</label>
            <input id="upPhone" type="tel" inputMode="tel" autoComplete="tel" placeholder="050-0000000" dir="ltr" value={f.phone} onChange={set('phone')} aria-describedby="upPhoneHint" aria-invalid={!!errs.phone || undefined} />
            <p className="hint-sm" id="upPhoneHint">נחשף לצד השני רק אחרי תשלום על הזמנה, כדי לתאם איסוף.</p><p className="err" role="alert">{errs.phone}</p></div>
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
              try { await resendCode(f.email); setResendIn(60); s.toast('שלחנו קוד חדש'); } catch (e2) { setErrs({ code: msg(e2) }); }
            }}>{resendIn > 0 ? `שליחה מחדש (${resendIn})` : 'שליחה מחדש'}</button>
          </div>
        </div>
      )}
    </form>
  );
}

function Reset({ onDone, go }: StepProps) {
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
      catch (e2) { setErrs({ code: msg(e2) }); }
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
            <p className="hint-sm">לפחות 8 תווים, עם אות אחת וספרה אחת לפחות.</p><p className="err" role="alert">{errs.pass}</p></div>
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
