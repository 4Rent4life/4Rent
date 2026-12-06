'use client';
// The personal area ("אזור אישי", /account/*): a side menu (a row of tabs on phones)
// around the section. AccountShell loads my bookings and items once (MineCtx) for every section.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useStore } from '@/lib/store';
import { MineCtx, useMine } from '@/components/booking/useMine';
import { Icon } from '@/components/ui/Icon';
import { RenterRecord } from './RenterRecord';

// ---------------------------------------------------------------------------
// Shell: side menu (a row of tabs on phones) + the section
// ---------------------------------------------------------------------------
export function AccountShell({ children }: { children: ReactNode }) {
  const s = useStore();
  const path = usePathname();
  const router = useRouter();
  const data = useMine();
  const u = s.user;
  // the personal area is not a search page: clear what was typed in the search box
  useEffect(() => { if (s.q) s.setQ(''); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.authReady) return (
    <main id="main" className="wrap acc-page" aria-busy="true">
      <div className="acc"><div className="acc-side sk" /><div className="acc-main"><span className="sk sk-line" /></div></div>
    </main>
  );
  if (!u) return (
    <main id="main" className="wrap acc-page">
      <div className="bk-empty">
        <span className="bk-empty-ic"><Icon name="lock" /></span>
        <h1>אזור אישי</h1>
        <p>כדי לראות הזמנות, הודעות ופריטים שאהבתם צריך להתחבר.</p>
        <button type="button" className="btn-primary" onClick={() => s.open('auth', 'in')}>התחברות</button>
      </div>
    </main>
  );

  const pending = data.mine.owner.filter(r => r.status === 'requested').length;
  const items = data.items?.length ?? 0, favs = s.favs.size;
  const nav: { href: string; label: string; icon: string; badge?: number; count?: number; sub?: string }[] = [
    { href: '/account', label: 'סקירה כללית', icon: 'grid' },
    { href: '/account/bookings', label: 'ההשכרות שלי', icon: 'cal', badge: pending, sub: pending ? (pending === 1 ? 'בקשה אחת מחכה לתשובה שלך' : `${pending} בקשות מחכות לתשובה שלך`) : 'בקשות והשכרות' },
    { href: '/account/chats', label: 'צ\'אטים', icon: 'chat', badge: s.chatUnread, sub: s.chatUnread ? (s.chatUnread === 1 ? 'הודעה חדשה אחת' : `${s.chatUnread} הודעות חדשות`) : 'שיחות עם משכירים ושוכרים' },
    { href: '/account/items', label: 'המודעות שלי', icon: 'key', count: data.items?.length, sub: items ? (items === 1 ? 'מודעה אחת' : `${items} מודעות`) : 'עוד לא פרסמת' },
    { href: '/account/favorites', label: 'פריטים שאהבתי', icon: 'heart', count: s.favs.size, sub: favs ? (favs === 1 ? 'פריט אחד שמור' : `${favs} פריטים שמורים`) : 'עוד לא שמרת' },
    { href: '/account/details', label: 'עדכון פרטים', icon: 'user', sub: 'שם, טלפון ותמונה' },
    ...(u.admin ? [{ href: '/admin', label: 'ניהול האתר', icon: 'shield', sub: 'למנהלים' }] : []),
  ];
  const hub = path === '/account';
  const here = nav.find(n => n.href !== '/account' && path.startsWith(n.href));
  const logout = async () => { await s.logout(); s.toast('התנתקת מהחשבון'); router.push('/'); };
  return (
    <MineCtx.Provider value={data}>
      <main id="main" className={`wrap acc-page${hub ? ' is-hub' : ' is-inner'}`}>
        {/* phones: the personal area opens on a plain menu; inner pages get one clear way back */}
        {hub ? (
          <div className="acc-hub">
            <div className="acc-hub-me">
              {u.avatar
                // eslint-disable-next-line @next/next/no-img-element
                ? <img className="acc-avatar" src={u.avatar} alt="" />
                : <span className="acc-avatar" aria-hidden="true">{u.first.slice(0, 1)}</span>}
              <b>שלום, {u.first}</b>
            </div>
            <nav aria-label="אזור אישי">
              <ul className="acc-hub-list">
                {nav.filter(n => n.href !== '/account').map(n => (
                  <li key={n.href}>
                    <Link href={n.href}>
                      <span className="acc-hub-ic" aria-hidden="true"><Icon name={n.icon} /></span>
                      <span className="acc-hub-t"><b>{n.label}</b>{n.sub && <small className={n.badge ? 'hot' : undefined}>{n.sub}</small>}</span>
                      {!!n.badge && <span className="pill-count" aria-hidden="true">{n.badge}</span>}
                      <Icon name="chev-l" className="acc-hub-go" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <RenterRecord />
            <button type="button" className="acc-hub-out" onClick={logout}><Icon name="logout" />התנתקות</button>
          </div>
        ) : (
          <Link href="/account" className="acc-back" aria-label={here ? `חזרה לאזור האישי (עכשיו: ${here.label})` : 'חזרה לאזור האישי'}><Icon name="chev-r" />אזור אישי</Link>
        )}
        <div className="acc">
          <aside className="acc-side" aria-label="אזור אישי">
            <div className="acc-me">
              {u.avatar
                // eslint-disable-next-line @next/next/no-img-element
                ? <img className="acc-avatar" src={u.avatar} alt="" />
                : <span className="acc-avatar" aria-hidden="true">{u.first.slice(0, 1)}</span>}
              <span className="acc-me-txt"><b>{u.first} {u.last}</b><small dir="ltr">{u.username}</small></span>
            </div>
            <nav className="acc-nav" aria-label="חלקי האזור האישי">
              <ul>
                {nav.map(n => {
                  const here = n.href === '/account' ? path === '/account' : path.startsWith(n.href);
                  return (
                    <li key={n.href}>
                      <Link href={n.href} aria-current={here ? 'page' : undefined}>
                        <Icon name={n.icon} /><span>{n.label}</span>
                        {!!n.badge && <span className="pill-count">{n.badge}<span className="sr-only"> חדשים</span></span>}
                        {!n.badge && !!n.count && <span className="acc-n">{n.count}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <button type="button" className="acc-out" onClick={logout}>
              <Icon name="logout" />התנתקות
            </button>
          </aside>
          <div className="acc-main">{children}</div>
        </div>
      </main>
    </MineCtx.Provider>
  );
}
