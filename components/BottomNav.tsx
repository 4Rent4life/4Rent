'use client';
// Phones: the main places of the site in a bar at the bottom, each icon with its name.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { glidePageTo, pageScroller } from '@/lib/scroll';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

// where the search box sits just under the header, so the keyboard opening below it never covers it
const searchTop = (el: HTMLElement) => {
  const box = el.closest('form') ?? el;
  const head = document.querySelector('.site-header')?.getBoundingClientRect();
  const offset = (head && head.height > 0 ? Math.max(0, head.bottom) : 0) + 12;
  return box.getBoundingClientRect().top + pageScroller().scrollTop - offset;
};
const focusSearch = () => {
  const el = document.getElementById('q');
  if (!el) return false;
  // Phones open the keyboard only for a field focused during the tap itself. So: focus a hidden
  // field at the top of the screen now (keyboard opens, nothing jumps), glide up at the same pace
  // as "בית", then hand the focus to the search box.
  const hold = document.createElement('input');
  hold.setAttribute('aria-hidden', 'true');
  hold.tabIndex = -1;
  hold.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px';
  document.body.appendChild(hold);
  hold.focus({ preventScroll: true });
  glidePageTo(searchTop(el), () => { el.focus({ preventScroll: true }); hold.remove(); });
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
