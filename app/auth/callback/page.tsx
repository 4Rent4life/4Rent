'use client';
// Google sends the person back here (Supabase OAuth, PKCE): trade the code for a
// session, then go back to the page they started from. A new Google account
// then finishes sign-up in CompleteProfileDialog.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AUTH_NEXT, finishGoogle } from '@/lib/account';
import { useStore } from '@/lib/store';
import { errorText } from '@/lib/errors';

export default function AuthCallback() {
  const router = useRouter();
  const s = useStore();
  const [err, setErr] = useState('');
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const q = new URLSearchParams(location.search);
    let next = '/';
    try { const n = sessionStorage.getItem(AUTH_NEXT); sessionStorage.removeItem(AUTH_NEXT); if (n?.startsWith('/') && !n.startsWith('//') && !n.startsWith('/auth/')) next = n; } catch { /* private mode */ }
    const code = q.get('code');
    if (!code) {
      // cancelled on Google's screen, or Supabase refused
      setErr(q.get('error') === 'access_denied' ? 'ההתחברות עם Google בוטלה.' : 'ההתחברות עם Google לא הושלמה. נסו שוב.');
      return;
    }
    finishGoogle(code).then(async () => {
      await s.refreshUser();
      router.replace(next);
    }, e => setErr(errorText(e, 'ההתחברות עם Google לא הושלמה. נסו שוב.')));
  }, [router, s]);
  return (
    <main className="wrap auth-callback" aria-live="polite">
      {err ? (
        <>
          <h1>{err}</h1>
          <div className="gate-actions">
            <button className="btn-primary" type="button" onClick={() => { router.replace('/'); s.open('auth', 'in'); }}>לנסות שוב</button>
            <button className="btn-ghost" type="button" onClick={() => router.replace('/')}>לדף הבית</button>
          </div>
        </>
      ) : <p className="g-sub">מתחברים עם Google…</p>}
    </main>
  );
}
