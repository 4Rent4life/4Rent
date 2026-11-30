'use client';
// The admin frame: icon rail (bottom bar on phones), greeting, global search.
// Only admins get in; the server checks again on every call.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { adminCall, sampleMode } from '@/lib/admin-client';
import type { SearchHit } from '@/lib/admin-types';
import { useStore } from '@/lib/store';
import { Icon } from '../Icon';
import { Avatar } from './ui';

const NAV = [
  { href: '/admin', label: 'סקירה כללית', icon: 'grid' },
  { href: '/admin/users', label: 'משתמשים', icon: 'user' },
  { href: '/admin/items', label: 'מודעות', icon: 'key' },
  { href: '/admin/bookings', label: 'הזמנות', icon: 'cal' },
  { href: '/admin/finance', label: 'כספים', icon: 'doc' },
  { href: '/admin/log', label: 'יומן פעולות', icon: 'clock' },
];

function greeting() {
  const h = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hour12: false }));
  return h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב';
}

export function AdminShell({ children }: { children: ReactNode }) {
  const s = useStore();
  const path = usePathname();
  const [sample, setSample] = useState(false);
  useEffect(() => setSample(sampleMode()), []);
  const me = s.user;
  const allowed = sample || !!me?.admin;

  if (!sample && !s.authReady) return <div className="adm"><div /><main className="adm-main"><div className="adm-sk" style={{ height: 300 }} /></main></div>;
  if (!allowed) return (
    <div className="adm" style={{ gridTemplateColumns: '1fr' }}>
      <main className="adm-main"><div className="adm-card adm-empty" style={{ maxWidth: 460, margin: '12vh auto' }}>
        <Icon name="lock" /><h1 style={{ fontFamily: 'var(--display)', fontWeight: 400, color: 'var(--text)' }}>אזור למנהלים בלבד</h1>
        <p>{me ? 'לחשבון הזה אין הרשאת מנהל.' : 'צריך להתחבר עם חשבון מנהל.'}</p>
        {me ? <Link href="/" className="adm-btn">חזרה לאתר</Link> : <button type="button" className="adm-btn primary" onClick={() => s.open('auth', 'in')}>התחברות</button>}
      </div></main>
    </div>
  );

  const first = me?.first || 'עמרי';
  return (
    <div className="adm" dir="rtl">
      <aside className="adm-rail" aria-label="ניווט ניהול">
        <span className="adm-logo" aria-hidden="true">4R</span>
        <nav>
          {NAV.map(n => {
            const here = n.href === '/admin' ? path === '/admin' : path.startsWith(n.href);
            return <Link key={n.href} href={n.href} aria-label={n.label} aria-current={here ? 'page' : undefined}><Icon name={n.icon} /><span className="tip">{n.label}</span></Link>;
          })}
        </nav>
        <Link href="/" className="adm-site" aria-label="חזרה לאתר"><Icon name="back" /></Link>
      </aside>
      <main className="adm-main" id="main">
        <div className="adm-top">
          <div className="adm-hello">
            <Avatar name={first} src={me?.avatar} size={46} />
            <div><h1>{greeting()}, {first}</h1><p>ניהול 4Rent{sample ? ' · נתוני דוגמה' : ''}</p></div>
          </div>
          <GlobalSearch />
        </div>
        {children}
      </main>
    </div>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState(''), [hits, setHits] = useState<SearchHit[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setHits(null); return; }
    const t = setTimeout(() => adminCall<SearchHit[]>('search', { q }).then(setHits, () => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setHits(null); };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, []);
  const tone = { user: 'k-sun', item: 'k-mint', booking: 'k-sky' } as const;
  const ic = { user: 'user', item: 'key', booking: 'cal' } as const;
  return (
    <div className="adm-search" ref={box} role="search">
      <Icon name="search" />
      <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="חיפוש משתמש, טלפון, מייל, מודעה או #הזמנה" aria-label="חיפוש בכל המערכת"
        onKeyDown={e => { if (e.key === 'Escape') setHits(null); }} />
      {hits && (
        <ul className="adm-hits">
          {hits.length ? hits.map(h => (
            <li key={`${h.kind}${h.id}`}><Link href={h.href} onClick={() => { setHits(null); setQ(''); }}>
              <span className={`k ${tone[h.kind]}`}><Icon name={ic[h.kind]} /></span>
              <span><b>{h.title}</b><small>{h.sub}</small></span>
            </Link></li>
          )) : <li className="adm-empty">לא נמצא כלום</li>}
        </ul>
      )}
    </div>
  );
}
