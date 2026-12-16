'use client';
// Back from Didit's own page (/verify/done?next=<page>), the fallback when the check couldn't run
// inside our page (DiditFrame): Didit's result reaches us by webhook a moment
// later, so we ask the database a few times, then say where things stand and lead back to
// the page the check started from (the item or the booking). Approved: straight back, and
// VerifiedDialog shows "הזהות אומתה בהצלחה" there.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { VERIFIED_NOTE } from './VerifiedDialog';
import { loadIdentity, startIdentityCheck, type IdentityStatus } from '@/lib/identity';
import { errorText } from '@/lib/errors';
import { Icon } from '@/components/ui/Icon';
import { COMPANY } from '@/components/info/LegalTexts';

const WAIT_MS = 800, TRIES = 35;   // about half a minute, asking often so an approval shows at once

const TEXT: Record<IdentityStatus, { title: string; sub: string }> = {
  approved: { title: 'הזהות אומתה', sub: 'אפשר להמשיך. לא נבקש את זה שוב.' },
  in_review: { title: 'האימות בבדיקה אצלנו', sub: 'נעדכן אותך במייל ברגע שהבדיקה תסתיים.' },
  declined: { title: 'האימות לא הצליח', sub: 'אפשר לנסות שוב, עם תעודה בתוקף ותאורה טובה.' },
  pending: { title: 'מחכים לתוצאה…', sub: 'זה לוקח בדרך כלל כמה שניות.' },
  unverified: { title: 'האימות לא הושלם', sub: 'אפשר להתחיל אותו שוב מכאן.' },
};

export function VerifyDone() {
  const router = useRouter();
  const [status, setStatus] = useState<IdentityStatus>('pending');
  const [next, setNext] = useState('/');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const n = new URLSearchParams(location.search).get('next');
    const back = n?.startsWith('/') && !n.startsWith('//') && !n.startsWith('/verify/') ? n : '/';
    setNext(back);
    let tries = 0, live = true;
    const ask = async () => {
      const r = await loadIdentity().catch(() => null);
      if (!live) return;
      const st = r?.status ?? 'pending';
      if (st === 'approved') {   // straight back to the item or booking, where a popup says it worked
        try { sessionStorage.setItem(VERIFIED_NOTE, '1'); } catch { /* the page below still says it */ }
        setStatus('approved'); router.replace(back); return;
      }
      if (st !== 'pending' || ++tries >= TRIES) { setStatus(st === 'pending' && tries >= TRIES ? 'unverified' : st); return; }
      setTimeout(ask, WAIT_MS);
    };
    ask();
    return () => { live = false; };
  }, [router]);

  const again = async () => {
    setBusy(true); setErr('');
    try { const s = await startIdentityCheck(next); if (s) setStatus(s); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  };

  const t = TEXT[status];
  return (
    <main id="main" className="wrap id-done" aria-live="polite">
      <span className={`id-done-ic ${status}`} aria-hidden="true"><Icon name={status === 'approved' ? 'check' : 'shield'} /></span>
      <h1>{t.title}</h1>
      <p className="g-sub">{t.sub}</p>
      {status === 'in_review' && <p className="hint-sm">שאלות? כתבו לנו ל-<a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></p>}
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      {status !== 'pending' && (
        <div className="gate-actions">
          {(status === 'declined' || status === 'unverified')
            && <button type="button" className="btn-primary" onClick={again} disabled={busy} aria-busy={busy}>{busy ? 'פותחים…' : 'לנסות שוב'}</button>}
          <Link href={next} className={status === 'approved' ? 'btn-primary' : 'btn-ghost'}>{status === 'approved' ? 'להמשיך' : 'חזרה'}</Link>
        </div>
      )}
    </main>
  );
}
