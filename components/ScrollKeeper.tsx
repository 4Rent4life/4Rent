'use client';
// Phones scroll inside <body> (see lib/scroll.ts), and Next.js only resets the window's scroll
// when the page changes. So: a new page opens at the top, and "back" returns to where you were.
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { pageScroller } from '@/lib/scroll';

const KEY = '4rent:scroll';
const saved = (): Record<string, number> => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };

export function ScrollKeeper() {
  const path = usePathname();
  const back = useRef(false);

  useEffect(() => {
    const onPop = () => { back.current = true; };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const el = pageScroller();
    if (el !== document.body) return;                       // computers: Next.js handles the window
    const to = back.current ? saved()[path] ?? 0 : 0;
    back.current = false;
    const go = () => el.scrollTo({ top: to, behavior: 'instant' as ScrollBehavior });
    if (!location.hash) { go(); requestAnimationFrame(go); }   // again once the new page has its full height
    let t: ReturnType<typeof setTimeout> | null = null;
    const keep = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => { const all = saved(); all[path] = el.scrollTop; try { sessionStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode */ } }, 150);
    };
    el.addEventListener('scroll', keep, { passive: true });
    return () => { if (t) clearTimeout(t); el.removeEventListener('scroll', keep); };
  }, [path]);

  return null;
}
