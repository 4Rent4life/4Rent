'use client';
// Phones: the main places of the site in a bar at the bottom, each icon with its name.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { pageScroller, scrollPageTo } from '@/lib/scroll';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

// "חיפוש": first up to the search row, only then the keyboard. Both happen inside the tap,
// because iPhones open the keyboard only for a field focused during the tap itself (the
// earlier trick, a hidden field holding the keyboard during a slow glide, made the page stick).
const focusSearch = () => {
  const el = document.getElementById('q');
  if (!el) return false;
  // 1. up until the search row sits at the top of the screen (12px below the edge)
  const row = (el.closest('.field') ?? el).getBoundingClientRect().top + pageScroller().scrollTop - 12;
  scrollPageTo({ top: Math.max(0, row), behavior: 'instant' as ScrollBehavior });
  el.focus({ preventScroll: true });                                                      // 2. keyboard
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
  // every item has the same two parts: a fixed icon box and a label, so all five line up
  return (
    <nav className="bnav" aria-label="ניווט ראשי">
      <a href="/" className="bnav-item" aria-current={path === '/' ? 'page' : undefined} onClick={e => { e.preventDefault(); s.resetHome(path === '/'); }}>
        <span className="bnav-icon"><Icon name="home" /></span><span className="bnav-label">בית</span>
      </a>
      <button type="button" className="bnav-item" onClick={search}>
        <span className="bnav-icon"><Icon name="search" /></span><span className="bnav-label">חיפוש</span>
      </button>
      <button type="button" className="bnav-item bnav-add" onClick={() => s.requireLogin(() => s.open('publish', true), 'צריך להתחבר לפני פרסום פריט.')}>
        <span className="bnav-icon"><span className="bnav-plus"><Icon name="plus" /></span></span><span className="bnav-label">פרסום</span>
      </button>
      <button type="button" className="bnav-item" onClick={() => s.requireLogin(() => s.open('panel', 'notes'), 'כדי לראות התראות צריך להתחבר קודם.')}
        aria-label={unread ? `התראות, ${unread} חדשות` : undefined}>
        <span className="bnav-icon"><Icon name="bell" />{unread > 0 && <span className="count" aria-hidden="true">{Math.min(99, unread)}</span>}</span>
        <span className="bnav-label">התראות</span>
      </button>
      {on ? (
        <Link href="/account" className="bnav-item" aria-current={path.startsWith('/account') ? 'page' : undefined}>
          <span className="bnav-icon">{s.user!.avatar
            // eslint-disable-next-line @next/next/no-img-element
            ? <img className="bnav-av" src={s.user!.avatar} alt="" />
            : <Icon name="user" />}</span>
          <span className="bnav-label">אזור אישי</span>
        </Link>
      ) : (
        <button type="button" className="bnav-item" onClick={() => s.open('auth', 'in')}>
          <span className="bnav-icon"><Icon name="user" /></span><span className="bnav-label">התחברות</span>
        </button>
      )}
    </nav>
  );
}
