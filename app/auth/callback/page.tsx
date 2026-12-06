'use client';
// Google sends the person back here (Supabase OAuth, PKCE): trade the code for a
// session, then go back to the page they started from. A new Google account
// then finishes sign-up in CompleteProfileDialog. When it fails (a suspended account, or a
// Google account that may not sign in yet) the page says so and gives our email.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AUTH_NEXT, finishGoogle } from '@/lib/account';
import { useStore } from '@/lib/store';
import { errorText } from '@/lib/errors';
import { COMPANY } from '@/components/info/LegalTexts';

const SUSPENDED = /banned|suspend|הושעה/i;

export default function AuthCallback() {
  const router = useRouter();
  const s = useStore();
  const [err, setErr] = useState(''), [help, setHelp] = useState(false);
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
      const why = `${q.get('error_code') ?? ''} ${q.get('error_description') ?? ''}`;
      setErr(SUSPENDED.test(why) ? 'החשבון הושעה.'
        : q.get('error') === 'access_denied' && !q.get('error_description') ? 'ההתחברות עם Google בוטלה.' : 'ההתחברות עם Google לא הושלמה.');
      setHelp(true);
      return;
    }
    finishGoogle(code).then(async () => {
      await s.refreshUser();
      router.replace(next);
    }, e => { const m = errorText(e, 'ההתחברות עם Google לא הושלמה.'); setErr(SUSPENDED.test(m) ? 'החשבון הושעה.' : m); setHelp(true); });
  }, [router, s]);
  return (
    <main className="wrap auth-callback" aria-live="polite">
      {err ? (
        <>
          <h1>{err}</h1>
          {help && <p className="g-sub">אם זה חוזר, או אם לדעתך זו טעות, כתבו לנו ל-<a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> ונבדוק.</p>}
          <div className="gate-actions">
            <button className="btn-primary" type="button" onClick={() => { router.replace('/'); s.open('auth', 'in'); }}>לנסות שוב</button>
            <button className="btn-ghost" type="button" onClick={() => router.replace('/')}>לדף הבית</button>
          </div>
        </>
      ) : <p className="g-sub">מתחברים עם Google…</p>}
    </main>
  );
}
