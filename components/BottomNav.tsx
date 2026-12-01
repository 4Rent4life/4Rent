'use client';
// Phones: the main places of the site in a bar at the bottom, each icon with its name.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { pageScroller, scrollPageTo } from '@/lib/scroll';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

// put the search box just under the header, so the keyboard opening below it never covers it
const placeSearch = (el: HTMLElement, smooth = true) => {
  const box = el.closest('form') ?? el;
  const head = document.querySelector('.site-header')?.getBoundingClientRect();
  const offset = (head && head.height > 0 ? Math.max(0, head.bottom) : 0) + 12;
  const glide = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches;   // glides up like "בית"
  scrollPageTo({ top: box.getBoundingClientRect().top + pageScroller().scrollTop - offset, behavior: glide ? 'smooth' : 'instant' as ScrollBehavior });
};
const focusSearch = () => {
  const el = document.getElementById('q');
  if (!el) return false;
  el.focus({ preventScroll: true });          // inside the tap, so the phone opens the keyboard
  placeSearch(el);
  // the keyboard shrinks the screen a moment later (and the phone may scroll on its own): place it again
  const vv = window.visualViewport;
  if (vv) {
    const again = () => { placeSearch(el); vv.removeEventListener('resize', again); };
    vv.addEventListener('resize', again);
    setTimeout(() => vv.removeEventListener('resize', again), 1200);
  }
  return true;
};

export function BottomNav() {
  const s = useStore();
  const path = usePathname();
  const router = useRouter();
  if (path.startsWith('/admin')) return null;
  const on = !!s.user;
  const unread = on ? s.unreadNotes + s.chatUnread : 0;
  const search = () => {
    if (path === '/' && focusSearch()) return;
    router.push('/');
    let n = 0;
    const t = setInterval(() => { if (focusSearch() || ++n > 20) clearInterval(t); }, 150);
  };
  return (
    <nav className="bnav" aria-label="ניווט ראשי">
      <a href="/" aria-current={path === '/' ? 'page' : undefined} onClick={e => { e.preventDefault(); s.resetHome(path === '/'); }}>
        <Icon name="home" /><span>בית</span>
      </a>
      <button type="button" onClick={search}><Icon name="search" /><span>חיפוש</span></button>
      <button type="button" className="bnav-add" onClick={() => s.requireLogin(() => s.open('publish', true), 'צריך להתחבר לפני פרסום פריט.')}>
        <span className="bnav-plus"><Icon name="plus" /></span><span>פרסום</span>
      </button>
      <button type="button" onClick={() => s.requireLogin(() => s.open('panel', 'notes'), 'כדי לראות הודעות צריך להתחבר קודם.')}
        aria-label={unread ? `הודעות, ${unread} חדשות` : undefined}>
        <span className="bnav-ic"><Icon name="bell" />{unread > 0 && <span className="count" aria-hidden="true">{Math.min(99, unread)}</span>}</span><span>הודעות</span>
      </button>
      {on ? (
        <Link href="/account" aria-current={path.startsWith('/account') ? 'page' : undefined}>
          {s.user!.avatar
            // eslint-disable-next-line @next/next/no-img-element
            ? <img className="bnav-av" src={s.user!.avatar} alt="" />
            : <Icon name="user" />}
          <span>אזור אישי</span>
        </Link>
      ) : (
        <button type="button" onClick={() => s.open('auth', 'in')}><Icon name="user" /><span>התחברות</span></button>
      )}
    </nav>
  );
}
