'use client';
// App-wide state: search filters, demo account, favorites, open dialogs, toast.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CAT, type Item } from './data';
import { freeOnDates } from './items';
import { km, type LatLon } from './geo';

// a chosen locality shows the items within this distance of it
export const NEAR_KM = 15;

export type DateRange = { start: Date | null; end: Date | null };
export type DemoUser = { username: string; first: string; last: string; phone: string; avatar?: string };
export type GuideTab = 'steps' | 'cost' | 'trust' | 'owners';
export type AuthView = 'in' | 'up' | 'reset';
export type LegalDoc = 'terms' | 'privacy' | 'access' | 'contact';

type Dialogs = {
  item: number | null;
  guide: GuideTab | null;
  auth: AuthView | null;
  account: boolean;
  gate: string | null;          // the message to show
  panel: 'favs' | 'notes' | null;
  publish: boolean;
  legal: LegalDoc | null;
};

const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem('4rent:' + k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem('4rent:' + k, JSON.stringify(v)); } catch { /* private mode */ } };

function useStoreValue(initialItems: Item[], source: 'supabase' | 'demo') {
  const [items] = useState(initialItems);
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');     // '' | 'r:<id>' | 'c:<locality>'
  const [near, setNear] = useState<LatLon | null>(null);   // the chosen locality's position
  const [dates, setDates] = useState<DateRange>({ start: null, end: null });
  const [view, setView] = useState<'list' | 'map'>('list');
  const [freeIds, setFreeIds] = useState<Set<number> | null>(null);   // items free on the chosen dates

  const [user, setUserState] = useState<DemoUser | null>(null);
  const [favs, setFavs] = useState<Set<number>>(new Set());
  const [seenNotes, setSeenNotes] = useState(false);
  const [dialogs, setDialogs] = useState<Dialogs>({ item: null, guide: null, auth: null, account: false, gate: null, panel: null, publish: false, legal: null });
  const [toastMsg, setToastMsg] = useState<{ text: string; n: number } | null>(null);
  const pending = useRef<(() => void) | null>(null);

  // restore the demo account and favorites after hydration
  useEffect(() => {
    const u = read<DemoUser | null>('user', null);
    setUserState(u && u.username ? u : null);
    setFavs(new Set(read<number[]>('favs', [])));
    setSeenNotes(read('seenNotes', false));
  }, []);

  const toast = useCallback((text: string) => setToastMsg(t => ({ text, n: (t?.n ?? 0) + 1 })), []);
  const open = useCallback(<K extends keyof Dialogs>(k: K, v: Dialogs[K]) => setDialogs(d => ({ ...d, [k]: v })), []);

  const setUser = useCallback((u: DemoUser | null) => { setUserState(u); write('user', u); }, []);
  const requireLogin = useCallback((action: () => void, message: string) => {
    if (user) return action();
    pending.current = action;
    open('gate', message);
  }, [user, open]);
  const runPending = useCallback(() => {
    const a = pending.current; pending.current = null;
    if (a) setTimeout(a, 150);
  }, []);

  const favsRef = useRef(favs);
  favsRef.current = favs;
  const toggleFav = useCallback((id: number) => {
    requireLogin(() => {
      const next = new Set(favsRef.current);
      const added = !next.has(id);
      if (added) next.add(id); else next.delete(id);
      write('favs', [...next]);
      setFavs(next);
      toast(added ? 'נשמר בפריטים שאהבתי' : 'הוסר מהפריטים שאהבתי');
    }, 'כדי לשמור פריטים שאהבתם צריך להתחבר קודם.');
  }, [requireLogin, toast]);

  const markNotesSeen = useCallback(() => { setSeenNotes(true); write('seenNotes', true); }, []);

  // which items are free on the chosen dates
  useEffect(() => {
    if (!dates.start) { setFreeIds(null); return; }
    let cancelled = false;
    freeOnDates(items, source, dates.start, dates.end ?? dates.start).then(ids => { if (!cancelled) setFreeIds(ids); });
    return () => { cancelled = true; };
  }, [items, source, dates.start, dates.end]);

  // filtering
  const filtersActive = cat !== 'all' || q.trim() !== '' || region !== '' || !!dates.start;
  const pool = useMemo(() => items.filter(it => {
    if (cat !== 'all' && it.categoryId !== cat) return false;
    if (region.startsWith('r:') && it.regionId !== region.slice(2)) return false;
    if (region.startsWith('c:') && (near ? km(near, [it.lat, it.lon]) > NEAR_KM : it.city !== region.slice(2))) return false;
    if (dates.start && freeIds && !freeIds.has(it.id)) return false;
    const words = q.trim().split(/\s+/).filter(Boolean);
    if (words.length) {
      const hay = `${it.title} ${CAT[it.categoryId].label} ${CAT[it.categoryId].words}`;
      if (!words.every(w => hay.includes(w))) return false;
    }
    return true;
  }), [items, cat, region, near, q, dates.start, freeIds]);
  const setPlace = useCallback((p: { value: string; near: LatLon | null }) => { setRegion(p.value); setNear(p.near); }, []);

  const clearFilters = useCallback(() => {
    setCat('all'); setQ(''); setRegion(''); setNear(null); setDates({ start: null, end: null }); setView('list');
  }, []);

  // Logo click: back to the home page as if freshly opened; the account stays signed in.
  const resetHome = useCallback(() => {
    clearFilters();
    setDialogs({ item: null, guide: null, auth: null, account: false, gate: null, panel: null, publish: false, legal: null });
    pending.current = null;
    // wait until the reset has rendered (the results shrink), then go to the top
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelectorAll('.rail-track, .cat-row').forEach(el => { el.scrollLeft = 0; });
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }));
  }, [clearFilters]);

  return {
    source, items, pool, filtersActive, clearFilters, resetHome,
    cat, setCat, q, setQ, region, setRegion, near, setPlace, dates, setDates, view, setView, freeIds, setFreeIds,
    user, setUser, requireLogin, runPending, favs, toggleFav, seenNotes, markNotesSeen,
    dialogs, open, toast, toastMsg,
  };
}

export type Store = ReturnType<typeof useStoreValue>;
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ initialItems, source, children }: { initialItems: Item[]; source: 'supabase' | 'demo'; children: ReactNode }) {
  const value = useStoreValue(initialItems, source);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}
