'use client';
// The admin frame: side menu with icon AND name for every page (a bar at the
// bottom on phones), greeting, global search. Only admins get in; the server
// checks again on every call. The main lists start loading as soon as it opens,
// so moving between pages is instant.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { adminCall, prefetchAdmin, sampleMode, useAdmin } from '@/lib/admin-client';
import type { Overview, SearchHit } from '@/lib/admin-types';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from './ui';

const NAV = [
  { href: '/admin', label: 'סקירה', full: 'סקירה כללית', icon: 'grid' },
  { href: '/admin/users', label: 'משתמשים', full: 'משתמשים', icon: 'user' },
  { href: '/admin/items', label: 'מודעות', full: 'מודעות', icon: 'key' },
  { href: '/admin/bookings', label: 'הזמנות', full: 'הזמנות', icon: 'cal', badge: 'waiting' },
  { href: '/admin/reports', label: 'דיווחים', full: 'דיווחים מהמשתמשים', icon: 'help' },
  { href: '/admin/emails', label: 'מיילים', full: 'מיילים שנשלחו', icon: 'mail', badge: 'failedMails' },
  { href: '/admin/finance', label: 'כספים', full: 'כספים וייצוא לאקסל', icon: 'doc' },
  { href: '/admin/log', label: 'יומן', full: 'יומן פעולות של מנהלים', icon: 'clock' },
] as const;

function greeting() {
  const h = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hour12: false }));
  return h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב';
}

export function AdminShell({ children }: { children: ReactNode }) {
  const s = useStore();
  const [sample, setSample] = useState(false);
  useEffect(() => setSample(sampleMode()), []);
  const me = s.user;
  const allowed = sample || !!me?.admin;

  if (!sample && !s.authReady) return <div className="adm"><div className="adm-rail" /><main className="adm-main"><div className="adm-sk" style={{ height: 300 }} /></main></div>;
  if (!allowed) return (
    <div className="adm" style={{ gridTemplateColumns: '1fr' }}>
      <main className="adm-main"><div className="adm-card adm-empty" style={{ maxWidth: 460, margin: '12vh auto' }}>
        <Icon name="lock" /><h1 style={{ fontFamily: 'var(--display)', fontWeight: 400, color: 'var(--text)' }}>אזור למנהלים בלבד</h1>
        <p>{me ? 'לחשבון הזה אין הרשאת מנהל.' : 'צריך להתחבר עם חשבון מנהל.'}</p>
        {me ? <Link href="/" className="adm-btn">חזרה לאתר</Link> : <button type="button" className="adm-btn primary" onClick={() => s.open('auth', 'in')}>התחברות</button>}
      </div></main>
    </div>
  );
  return <Frame first={me?.first || 'עמרי'} avatar={me?.avatar} sample={sample}>{children}</Frame>;
}

function Frame({ first, avatar, sample, children }: { first: string; avatar?: string; sample: boolean; children: ReactNode }) {
  const path = usePathname();
  const { data: ov } = useAdmin<Overview>('overview', { range: 30 });
  // load the lists in the background: every page opens ready
  useEffect(() => { for (const op of ['users', 'items', 'bookings']) prefetchAdmin(op); prefetchAdmin('emails', { days: 30 }); }, []);
  const badge = (k?: string) => (k && ov ? ov.attention.find(x => x.key === k)?.count ?? 0 : 0);
  return (
    <div className="adm" dir="rtl">
      <a className="adm-skip" href="#adm-main">דילוג לתוכן</a>
      <aside className="adm-rail" aria-label="ניווט ניהול">
        <Link href="/" className="adm-logo" aria-label="4Rent, חזרה לאתר" title="חזרה לאתר 4Rent">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="adm-logo-crop"><img src="/logo.jpeg" alt="" width={118} height={118} /></span>
        </Link>
        <nav>
          {NAV.map(n => {
            const here = n.href === '/admin' ? path === '/admin' : path.startsWith(n.href);
            const count = badge('badge' in n ? n.badge : undefined);
            return (
              <Link key={n.href} href={n.href} aria-current={here ? 'page' : undefined} title={n.full}
                aria-label={count ? `${n.full}, ${count} דורשים טיפול` : n.full}>
                <span className="ic"><Icon name={n.icon} />{count > 0 && <span className="badge" aria-hidden="true">{count > 99 ? '99+' : count}</span>}</span>
                <span className="lb">{n.label}</span>
              </Link>
            );
          })}
        </nav>
        <Link href="/" className="adm-site" title="חזרה לאתר 4Rent"><span className="ic"><Icon name="back" /></span><span className="lb">לאתר</span></Link>
      </aside>
      <main className="adm-main" id="adm-main" tabIndex={-1}>
        <div className="adm-top">
          <div className="adm-hello">
            <Avatar name={first} src={avatar} size={46} />
            <div><p className="adm-hello-t">{greeting()}, {first}</p><p>ניהול 4Rent{sample ? ' · נתוני דוגמה' : ''}</p></div>
          </div>
          {/* phones: the bottom bar has no room for 'back to the site', so it sits up here */}
          <Link href="/" className="adm-top-site" aria-label="חזרה לאתר 4Rent">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="adm-logo-crop"><img src="/logo.jpeg" alt="" width={118} height={118} /></span>
            <span>לאתר</span><Icon name="back" />
          </Link>
          <GlobalSearch />
        </div>
        {children}
      </main>
    </div>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState(''), [hits, setHits] = useState<SearchHit[] | null>(null), [i, setI] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setHits(null); return; }
    const t = setTimeout(() => adminCall<SearchHit[]>('search', { q }).then(h => { setHits(h); setI(-1); }, () => setHits([])), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setHits(null); };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, []);
  const tone = { user: 'k-sun', item: 'k-mint', booking: 'k-sky' } as const;
  const ic = { user: 'user', item: 'key', booking: 'cal' } as const;
  const kind = { user: 'משתמש', item: 'מודעה', booking: 'הזמנה' } as const;
  const go = (h: SearchHit) => { setHits(null); setQ(''); router.push(h.href); };
  return (
    <div className="adm-search" ref={box} role="search">
      <Icon name="search" />
      <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="חיפוש: שם, טלפון, מייל, ת״ז, מודעה או מספר הזמנה" aria-label="חיפוש בכל המערכת"
        role="combobox" aria-expanded={!!hits} aria-controls="admHits" aria-activedescendant={i >= 0 ? `admHit${i}` : undefined}
        onKeyDown={e => {
          if (!hits?.length) { if (e.key === 'Escape') setHits(null); return; }
          if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(hits.length - 1, x + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); }
          if (e.key === 'Enter' && i >= 0) { e.preventDefault(); go(hits[i]); }
          if (e.key === 'Escape') setHits(null);
        }} />
      {hits && (
        <ul className="adm-hits" id="admHits" role="listbox" aria-label="תוצאות חיפוש">
          {hits.length ? hits.map((h, n) => (
            <li key={`${h.kind}${h.id}`} id={`admHit${n}`} role="option" aria-selected={i === n}>
              <Link href={h.href} onClick={() => { setHits(null); setQ(''); }} className={i === n ? 'on' : undefined}>
                <span className={`k ${tone[h.kind]}`}><Icon name={ic[h.kind]} /></span>
                <span><b>{h.title}</b><small>{kind[h.kind]} · {h.sub}</small></span>
              </Link>
            </li>
          )) : <li className="adm-empty">לא נמצא כלום עבור ״{q}״</li>}
        </ul>
      )}
    </div>
  );
}
