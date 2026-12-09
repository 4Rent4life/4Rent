'use client';
// App-wide state, shared by every page through React context: useStore().
//
// It is put together from small hooks, one per subject:
//   useSearch     – filters, results and "related" results (rules in lib/search.ts)
//   useLocation   – the device location
//   useAccount    – the signed-in account, profile photo, "sign in first"
//   useFavorites  – the hearts
//   useInbox      – the bell and unread chats
//   useDialogs    – which dialog is open, the toast
// This file adds the listings themselves and moving around the site (home, results, item).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Item } from '../data';
import { glidePageTo, scrollPageTo } from '../scroll';
import { useAccount } from './useAccount';
import { useDialogs } from './useDialogs';
import { useFavorites } from './useFavorites';
import { useInbox } from './useInbox';
import { useRecentSearches } from './useRecentSearches';
import { useHandledNotes } from './useHandledNotes';
import { useLocation } from './useLocation';
import { useSearch } from './useSearch';

export { NEAR_KM, NO_MORE, moreCount, type MoreFilters, type SortBy } from '../search';
export type { DateRange } from './useSearch';
export type { AuthView, GuideTab, LegalDoc } from './useDialogs';
export type { LocStatus } from './useLocation';

function useStoreValue(initialItems: Item[], source: 'supabase' | 'demo') {
  const router = useRouter();
  const pathname = usePathname();

  // the listings: the server's list, plus items published in this browser, which show at
  // once, before the cached list catches up
  const [items, setItems] = useState(initialItems);
  const added = useRef<Item[]>([]);
  useEffect(() => {
    const mine = added.current.filter(a => !initialItems.some(i => i.id === a.id));
    setItems(mine.length ? [...mine, ...initialItems] : initialItems);   // same list = no re-render, no second availability query
  }, [initialItems]);
  const addItem = useCallback((it: Item) => {
    added.current = [it, ...added.current.filter(a => a.id !== it.id)];
    setItems(list => [it, ...list.filter(i => i.id !== it.id)]);
  }, []);

  const { dialogs, open, closeAll, toast, toastMsg } = useDialogs();
  const { me, locStatus, locate, dismissLocation, forgetLocation } = useLocation();
  const search = useSearch(items, source, me);
  const account = useAccount({ setItems, open });
  const { user, userRef, requireLogin, dropPending } = account;
  const uid = user?.id ?? null;
  const { favs, toggleFav } = useFavorites({ uid, userRef, requireLogin, toast });
  const inbox = useInbox(uid);
  const handledNotes = useHandledNotes(uid, inbox.bookings);
  // every search that runs (hero, header, a suggestion) goes into "חיפושים אחרונים"
  const recentSearches = useRecentSearches(uid);
  const { addRecent } = recentSearches;
  useEffect(() => { if (search.q) addRecent(search.q); }, [search.q, addRecent]);

  const { clearFilters } = search;
  const toTop = (smooth = false) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const glide = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    // gliding up ("בית" in the bottom bar): the carousels stay where they are, only the page moves
    if (glide) { glidePageTo(0); return; }
    document.querySelectorAll('.rail-track, .cat-row').forEach(el => el.scrollTo({ left: 0, behavior: 'instant' as ScrollBehavior }));
    scrollPageTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }));

  // Logo click: back to the home page as if freshly opened; the account stays signed in.
  // smooth: glide up to the top (the bottom bar's "בית" while already on the home page)
  const resetHome = useCallback((smooth = false) => {
    clearFilters();
    closeAll();
    dropPending();
    if (pathname !== '/') router.push('/');
    toTop(smooth && pathname === '/');
  }, [clearFilters, closeAll, dropPending, pathname, router]);

  // after a search: show the results (from another page, go home first)
  const toResults = useCallback(() => {
    if (pathname !== '/') { router.push('/#items'); return; }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => document.getElementById('items')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }));
  }, [pathname, router]);

  const openItem = useCallback((id: number) => router.push(`/item/${id}`), [router]);

  return {
    source, items, addItem, resetHome, toResults, openItem,
    ...search,
    me, locStatus, locate, dismissLocation, forgetLocation,
    user, authReady: account.authReady, setAvatar: account.setAvatar, logout: account.logout, refreshUser: account.refreshUser,
    requireLogin, runPending: account.runPending,
    favs, toggleFav,
    ...inbox,
    ...recentSearches,
    ...handledNotes,
    dialogs, open, toast, toastMsg,
  };
}

export type Store = ReturnType<typeof useStoreValue>;
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ initialItems, source, children }: { initialItems: Item[]; source: 'supabase' | 'demo'; children: ReactNode }) {
  const value = useStoreValue(initialItems, source);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The app-wide state. Only inside StoreProvider (app/layout.tsx wraps every page). */
export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}
