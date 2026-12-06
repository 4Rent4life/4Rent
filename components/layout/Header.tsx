'use client';
// The site header: logo (back to the home page), quick search on inner pages, guide,
// favourites, the bell, sign-in / personal area, publish. Phones use the bottom bar instead.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { TitleSuggest } from '@/components/listings/TitleSuggest';
import { RecentSearches } from '@/components/listings/RecentSearches';
import { Icon } from '@/components/ui/Icon';

export function Header() {
  const s = useStore();
  const path = usePathname();
  const [text, setText] = useState(s.q);
  useEffect(() => setText(s.q), [s.q]);
  const [focus, setFocus] = useState(false);   // an empty, focused box shows "חיפושים אחרונים"
  const on = !!s.user;
  const bell = s.unreadNotes + s.chatUnread + s.rateDue.length;   // the bell badge
  // home page: the big search in the hero is the only one (phones hide this header there)
  const home = path === '/';
  return (
    <header className={`site-header${home ? ' is-home' : ''}`}>
      <div className="header-row">
        <a href="/" className="brand" aria-label="4Rent – לעמוד הבית" onClick={e => { e.preventDefault(); s.resetHome(); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="brand-crop"><img src="/logo.jpeg" alt="4Rent – השכרת פריטים בין אנשים" width={234} height={234} /></span>
        </a>

        {!home && <form className="top-search" role="search" aria-label="חיפוש מהיר"
          onSubmit={e => { e.preventDefault(); s.setQ(text); s.toResults(); }}>
          <Icon name="search" />
          <label htmlFor="tq" className="sr-only">מה תרצו לשכור?</label>
          <input id="tq" type="search" placeholder="מה תרצו לשכור?" autoComplete="off"
            value={text} onChange={e => setText(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} />
          <TitleSuggest text={text} onPick={t => { setText(t); s.setQ(t); s.toResults(); }} />
          <RecentSearches show={focus && !text.trim()} onPick={t => { setText(t); s.setQ(t); (document.activeElement as HTMLElement | null)?.blur(); s.toResults(); }} />
          <button type="button" className="how-btn" onClick={() => s.open('guide', 'steps')}>
            <Icon name="help" />איך זה עובד
          </button>
        </form>}

        <div className="header-actions">
          {home && (
            <button type="button" className="how-btn head-how" onClick={() => s.open('guide', 'steps')}>
              <Icon name="help" />איך זה עובד
            </button>
          )}
          <button className="icon-btn" type="button" aria-haspopup="dialog"
            aria-label={on && s.favs.size ? `פריטים שאהבתי, ${s.favs.size}` : 'פריטים שאהבתי'}
            onClick={() => s.requireLogin(() => s.open('panel', 'favs'), 'כדי לראות פריטים שאהבתם צריך להתחבר קודם.')}>
            <Icon name="heart" />
            {on && s.favs.size > 0 && <span className="count">{s.favs.size}</span>}
          </button>
          <button className="icon-btn" type="button" aria-haspopup="dialog"
            aria-label={on && bell ? `התראות והודעות, ${bell} חדשות` : 'התראות והודעות'}
            onClick={() => s.requireLogin(() => s.open('panel', 'notes'), 'כדי לראות התראות צריך להתחבר קודם.')}>
            <Icon name="bell" />
            {on && bell > 0 && <span className="count" aria-hidden="true">{Math.min(99, bell)}</span>}
          </button>
          {on ? (
            // aria-label: the visible label is hidden on narrower screens, leaving only the photo
            <Link href="/account" className="login-btn" aria-label="אזור אישי" aria-current={path.startsWith('/account') ? 'page' : undefined}>
              {s.user!.avatar
                // eslint-disable-next-line @next/next/no-img-element
                ? <img className="avatar-img" src={s.user!.avatar} alt="" />
                : <span className="avatar-sm">{s.user!.first.slice(0, 1)}</span>}
              <span id="loginLabel">אזור אישי</span>
            </Link>
          ) : (
            <button className="login-btn" type="button" aria-label="התחברות" onClick={() => s.open('auth', 'in')}>
              <Icon name="user" /><span id="loginLabel">התחברות</span>
            </button>
          )}
          <button className="publish-btn" type="button" aria-label="פרסום פריט"
            onClick={() => s.requireLogin(() => s.open('publish', true), 'צריך להתחבר לפני פרסום פריט.')}>
            <Icon name="plus" /><span>פרסום פריט</span>
          </button>
        </div>
      </div>
    </header>
  );
}
