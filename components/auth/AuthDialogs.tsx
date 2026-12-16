'use client';
// Sign up / sign in / reset with real accounts (Supabase Auth, see lib/account.ts).
// Username 3–20 of a-z 0-9 _ . (not case-sensitive), password 8+ with a letter and a digit,
// email verified by a 6-digit code. Sign-in is username or email + password, or Google.
// This file holds the dialog with its tabs and the sign-in tab; the rest are siblings.
import { useState } from 'react';
import { norm, signIn } from '@/lib/account';
import { useStore, type AuthView } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { errorText } from '@/lib/errors';
import { SignUp } from './SignUp';
import { PasswordInput } from './PasswordInput';
import { GoogleButton } from './GoogleButton';
import { Reset } from './ResetPassword';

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

export type StepProps = { onDone: (msg: string) => Promise<void>; go: (v: AuthView) => void };

function SignIn({ onDone, go }: StepProps) {
  const [u, setU] = useState(''), [p, setP] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [keep, setKeep] = useState(true);
  return (
    <form className="publish-form" role="tabpanel" noValidate onSubmit={async e => {
      e.preventDefault();
      if (!norm(u) || !p) { setErr('כתבו שם משתמש או מייל, וסיסמה'); return; }
      setBusy(true);
      try { await signIn(u, p, keep); await onDone('התחברת בהצלחה'); }
      catch (e2) { setErr(errorText(e2)); }        // keep both fields so a typo is easy to fix
      finally { setBusy(false); }
    }}>
      <h2 id="authTitle">כניסה לחשבון</h2>
      <GoogleButton label="כניסה עם Google" keep={keep} or="או עם שם משתמש/מייל" />
      <div className="f"><label htmlFor="inUser">שם משתמש או מייל</label>
        <input id="inUser" autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" autoFocus value={u} onChange={e => { setU(e.target.value); setErr(''); }} aria-invalid={!!err || undefined} /></div>
      <div className="f"><label htmlFor="inPass">סיסמה</label>
        <PasswordInput id="inPass" value={p} onChange={v => { setP(v); setErr(''); }} autoComplete="current-password" invalid={!!err} /></div>
      <div className="signin-row">
        <label className="remember">
          <input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />
          <span className="remember-box" aria-hidden="true">
            <svg viewBox="0 0 24 24" style={{ width: 15, height: 15 }}><polygon points="2,12.97 4.28,10.69 9.1,15.25 19.58,3.9 22,6.18 9.1,20.07" /></svg>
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
