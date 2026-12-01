'use client';
// App-wide state: search filters, location, the signed-in account, favorites, open dialogs, toast.
import { glidePageTo, scrollPageTo } from '@/lib/scroll';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CAT, type Item } from './data';
import { freeOnDates, supabase } from './items';
import { loadAccount, removeProfilePhoto, setProfilePhoto, signOut, type Account } from './account';
import { addFav, loadFavs, markNotesRead, myBookings, myNotes, removeFav, watchMine, type Note } from './bookings-client';
import { km, type LatLon } from './geo';

// a chosen locality shows the items within this distance of it
export const NEAR_KM = 15;

export type DateRange = { start: Date | null; end: Date | null };
export type GuideTab = 'steps' | 'cost' | 'trust' | 'owners';
export type AuthView = 'in' | 'up' | 'reset';
export type LegalDoc = 'terms' | 'privacy' | 'access' | 'contact';

// "מסננים נוספים"
export type SortBy = 'best' | 'price-asc' | 'price-desc' | 'near' | 'rating';
export type MoreFilters = { min: number | null; max: number | null; maxKm: number | null; verified: boolean; fast: boolean; minRating: number | null; sort: SortBy };
export const NO_MORE: MoreFilters = { min: null, max: null, maxKm: null, verified: false, fast: false, minRating: null, sort: 'best' };
export const moreCount = (m: MoreFilters) =>
  [m.min !== null || m.max !== null, m.maxKm !== null, m.verified, m.fast, m.minRating !== null, m.sort !== 'best'].filter(Boolean).length;

export type LocStatus = 'unknown' | 'asking' | 'granted' | 'denied' | 'dismissed' | 'failed';

type Dialogs = {
  guide: GuideTab | null;
  auth: AuthView | null;
  gate: string | null;          // the message to show
  panel: 'favs' | 'notes' | null;
  publish: boolean;
  legal: LegalDoc | null;
  share: number | null;         // id of the item being shared
};
const NO_DIALOGS: Dialogs = { guide: null, auth: null, gate: null, panel: null, publish: false, legal: null, share: null };

const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem('4rent:' + k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem('4rent:' + k, JSON.stringify(v)); } catch { /* private mode */ } };

// Search words: a word also matches its plural/feminine form and a few everyday synonyms
// ("מקדחה" finds "מקדח" and "מברגה", "אוהלים" finds "אוהל").
const SYNONYMS: Record<string, string[]> = {
  מקדחה: ['מקדח', 'מברגה', 'דריל'], מברגה: ['מקדחה', 'מקדח'], אוהל: ['טנט'], סקי: ['סנובורד', 'שלג', 'גלישה'],
  מצלמה: ['קנון', 'ניקון', 'סוני', 'גופרו', 'camera'], רמקול: ['בידורית', 'jbl', 'מגבר'], עגלה: ['טיולון', 'עגלת'],
  אופניים: ['אופני', 'קורקינט'], רחפן: ['dji', 'drone'], מזוודה: ['טרולי', 'מזוודות'], שולחן: ['שולחנות'], כיסא: ['כיסאות'],
};
const stem = (w: string) => (w.length > 3 ? w.replace(/(ים|ות|ה|ת)$/u, '') : w);
const wordForms = (w: string) => { const l = w.toLowerCase(); return [l, stem(l), ...(SYNONYMS[l] ?? []), ...(SYNONYMS[stem(l)] ?? [])]; };

// Query understanding, the way big marketplaces do it: guess which category a search is
// about (from words people use for things in it), so the results can also show items from
// that category even when the exact words aren't in their titles ("מקדחה" → כלי עבודה).
const CAT_WORDS: Record<string, string[]> = {
  tools: ['מקדח', 'מברג', 'פטיש', 'מסור', 'מסורית', 'סולם', 'מלטש', 'דיסק', 'קומפרסור', 'גנרטור', 'כלי עבודה', 'שיפוץ', 'ריתוך', 'מכסחה', 'גיזום', 'שואב', 'מכונת שטיפה', 'בורג', 'ברגים', 'צבע'],
  camping: ['אוהל', 'טנט', 'שק שינה', 'מזרן', 'גזיה', 'צידנית', 'כיסא מתקפל', 'קמפינג', 'טיול', 'פנס', 'ערסל', 'תרמיל', 'מנגל', 'שטח', 'צימר'],
  photo: ['מצלמ', 'עדשה', 'חצובה', 'רחפן', 'גופרו', 'קנון', 'ניקון', 'סוני', 'צילום', 'תאורה', 'פלאש', 'גימבל', 'מיקרופון'],
  electronics: ['מחשב', 'לפטופ', 'מקרן', 'מסך', 'טלוויזיה', 'פלייסטיישן', 'אקסבוקס', 'קונסולה', 'נינטנדו', 'אייפד', 'טאבלט', 'vr', 'משקפי', 'רמקול', 'אוזניות', 'מדפסת'],
  sport: ['אופני', 'קורקינט', 'סאפ', 'קיאק', 'גלשן', 'שנורקל', 'צלילה', 'משקולות', 'הליכון', 'טניס', 'כדור', 'סקייטבורד', 'רולר', 'קייט', 'חתירה', 'פאדל'],
  ski: ['סקי', 'סנובורד', 'שלג', 'מגפי', 'קסדה', 'חליפת', 'כפפות', 'חרמון', 'משקפת סקי'],
  party: ['רמקול', 'בידורית', 'מגבר', 'מיקרופון', 'תאורת', 'שולחן', 'כיסא', 'אוהל אירועים', 'מכונת עשן', 'מסיבה', 'אירוע', 'חתונה', 'יום הולדת', 'קריוקי', 'פופקורן', 'בלונים'],
  kids: ['עגלה', 'עגלת', 'טיולון', 'כיסא בטיחות', 'סלקל', 'לול', 'עריסה', 'מנשא', 'תינוק', 'ילד', 'בוסטר', 'משחק', 'טרמפולינה', 'מתנפח'],
  travel: ['מזוודה', 'מזוודות', 'טרולי', 'תיק', 'גגון', 'מנשא אופניים', 'נסיעה', 'חופשה', 'טיסה', 'וו גרירה', 'עגלה נגררת'],
  music: ['גיטרה', 'פסנתר', 'אורגן', 'תופים', 'כינור', 'קלידים', 'מגבר', 'מיקסר', 'כלי נגינה', 'די ג', 'dj', 'עמדת'],
  clothing: ['שמלה', 'חליפה', 'ז׳קט', "ז'קט", 'מעיל', 'תחפושת', 'שמלת', 'ערב', 'חתונה', 'תכשיט', 'תיק יד', 'נעלי'],
};
/** Categories a search is probably about, best first. */
export function guessCategories(q: string, items: Item[]): string[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const score = new Map<string, number>();
  const add = (cat: string, n: number) => score.set(cat, (score.get(cat) ?? 0) + n);
  const text = q.trim().toLowerCase();
  for (const [cat, list] of Object.entries(CAT_WORDS)) {
    for (const k of list) if (text.includes(k) || words.some(w => wordForms(w).some(f => f.length > 2 && k.startsWith(f)))) add(cat, 3);
  }
  for (const c of Object.values(CAT)) {
    const hay = `${c.label} ${c.words}`.toLowerCase();
    if (words.some(w => wordForms(w).some(f => f.length > 2 && hay.includes(f)))) add(c.id, 2);
  }
  // the categories of items whose titles match count too
  for (const it of items) {
    const t = it.title.toLowerCase();
    if (words.some(w => wordForms(w).some(f => f.length > 2 && t.includes(f)))) add(it.categoryId, 1);
  }
  const best = [...score.entries()].filter(([c]) => c !== 'all').sort((a, b) => b[1] - a[1]);
  if (!best.length) return [];
  return best.filter(([, n]) => n >= best[0][1] * 0.6).slice(0, 2).map(([c]) => c);
}
/** One typo forgiven in longer words ("מצלמא" finds "מצלמה"). */
const near1 = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
};
const matchesWord = (hay: string, w: string) =>
  wordForms(w).some(f => f && hay.includes(f)) || (w.length >= 4 && hay.split(/[\s,.:;()\-–]+/).some(t => near1(t, w.toLowerCase())));

function useStoreValue(initialItems: Item[], source: 'supabase' | 'demo') {
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState(initialItems);
  // items published in this browser show at once, before the cached list catches up
  const added = useRef<Item[]>([]);
  useEffect(() => {
    setItems([...added.current.filter(a => !initialItems.some(i => i.id === a.id)), ...initialItems]);
  }, [initialItems]);
  const addItem = useCallback((it: Item) => {
    added.current = [it, ...added.current.filter(a => a.id !== it.id)];
    setItems(list => [it, ...list.filter(i => i.id !== it.id)]);
  }, []);
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');     // '' | 'r:<id>' | 'c:<locality>'
  const [near, setNear] = useState<LatLon | null>(null);   // the chosen locality's position
  const [dates, setDates] = useState<DateRange>({ start: null, end: null });
  const [view, setView] = useState<'list' | 'map'>('list');
  const [freeIds, setFreeIds] = useState<Set<number> | null>(null);   // items free on the chosen dates
  const [weekendFree, setWeekendFree] = useState<Set<number> | null>(null);   // items free this coming weekend (card badge)
  const [more, setMore] = useState<MoreFilters>(NO_MORE);

  const [me, setMe] = useState<LatLon | null>(null);       // the device location, once allowed
  const [locStatus, setLocStatus] = useState<LocStatus>('unknown');

  const [user, setUser] = useState<Account | null>(null);
  const [authReady, setAuthReady] = useState(false);   // the first account check finished
  const [favs, setFavs] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState<Note[]>([]);
  const [chatUnread, setChatUnread] = useState(0);   // unread chat messages over all my bookings
  const [dialogs, setDialogs] = useState<Dialogs>(NO_DIALOGS);
  const [toastMsg, setToastMsg] = useState<{ text: string; n: number } | null>(null);
  const pending = useRef<(() => void) | null>(null);

  const locate = useCallback((quiet = false) => {
    if (!navigator.geolocation) { setLocStatus('denied'); return; }
    if (!quiet) setLocStatus('asking');
    const ok = (p: GeolocationPosition) => {
      const at: [number, number] = [p.coords.latitude, p.coords.longitude];
      setMe(at); setLocStatus('granted');
      write('locGranted', true); write('lastLoc', at);     // approved on this device: never ask again here
    };
    const fail = (e: GeolocationPositionError) => {
      if (e.code === e.PERMISSION_DENIED) {
        write('locGranted', false);                       // blocked in the browser or phone settings
        setLocStatus(quiet ? 'unknown' : 'denied');
      } else if (quiet) setLocStatus(read('lastLoc', null) ? 'granted' : 'unknown');
      else setLocStatus('failed');                        // allowed, but no position came back
    };
    // a quick rough fix first (phones indoors often time out on GPS), then the precise one quietly
    navigator.geolocation.getCurrentPosition(p => {
      ok(p);
      navigator.geolocation.getCurrentPosition(ok, () => {}, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    }, fail, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  }, []);
  // "not now" lasts for this visit only: the banner asks again next time until location is approved
  const dismissLocation = useCallback(() => { setLocStatus('dismissed'); try { sessionStorage.setItem('4rent:locDismissed', '1'); } catch { /* private mode */ } }, []);

  // the signed-in account (Supabase keeps the session in this browser)
  useEffect(() => {
    const c = supabase();
    if (!c) { setAuthReady(true); return; }
    let alive = true;
    const refresh = () => loadAccount().then(a => { if (alive) setUser(a); }, () => { if (alive) setUser(null); })
      .finally(() => { if (alive) setAuthReady(true); });
    refresh();
    const { data } = c.auth.onAuthStateChange(ev => {
      if (ev === 'SIGNED_OUT') setUser(null);
      else if (ev === 'SIGNED_IN' || ev === 'USER_UPDATED') setTimeout(refresh, 0);   // not inside the auth callback
    });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);

  // reuse a location the browser already allows
  useEffect(() => {
    try { localStorage.removeItem('4rent:user'); localStorage.removeItem('4rent:accounts'); } catch { /* old demo accounts */ }
    try { localStorage.removeItem('4rent:locDismissed'); } catch { /* old "never ask" flag */ }
    // approved before on this device: use the last place at once. Refresh it only when the
    // browser says it is still allowed, because asking for the position again makes some
    // browsers (Safari on iPhone) show their own "allow location?" box on every visit.
    if (read('locGranted', false)) {
      const last = read<[number, number] | null>('lastLoc', null);
      if (last) setMe(last);
      setLocStatus('granted');
      navigator.permissions?.query({ name: 'geolocation' }).then(p => {
        if (p.state === 'granted') locate(true);
        else if (p.state === 'denied') { write('locGranted', false); setLocStatus('unknown'); }
      }).catch(() => { /* keep the saved place */ });
      if (!last) locate(true);
      return;
    }
    try { if (sessionStorage.getItem('4rent:locDismissed')) setLocStatus('dismissed'); } catch { /* private mode */ }
    navigator.permissions?.query({ name: 'geolocation' }).then(p => {
      if (p.state === 'granted') locate(true);
      else if (p.state === 'denied') setLocStatus('denied');
    }).catch(() => { /* older browsers: the banner asks */ });
  }, [locate]);

  const toast = useCallback((text: string) => setToastMsg(t => ({ text, n: (t?.n ?? 0) + 1 })), []);
  const open = useCallback(<K extends keyof Dialogs>(k: K, v: Dialogs[K]) => setDialogs(d => ({ ...d, [k]: v })), []);

  // profile photo: stored in Supabase, so every visitor sees it on the owner's listings and profile
  const userRef = useRef(user);
  userRef.current = user;
  const setAvatar = useCallback(async (photo: Blob | undefined) => {
    const u = userRef.current;
    if (!u) return;
    let next: { path?: string; url?: string } = {};
    if (photo) next = await setProfilePhoto(u.id, photo, u.avatarPath);
    else await removeProfilePhoto(u.id, u.avatarPath);
    setUser(cur => (cur ? { ...cur, avatar: next.url, avatarPath: next.path } : cur));
    setItems(list => list.map(it => (it.ownerId === u.id ? { ...it, ownerAvatar: next.url } : it)));
  }, []);
  const logout = useCallback(async () => { await signOut(); setUser(null); }, []);
  const refreshUser = useCallback(async () => {
    const a = await loadAccount();
    setUser(a);
    // a changed first name shows on my own listings at once (other visitors get it from the
    // rebuilt pages; chats and profiles read the name live from the database)
    if (a) setItems(list => list.map(it => (it.ownerId === a.id && it.ownerFirstName !== a.first ? { ...it, ownerFirstName: a.first } : it)));
  }, []);
  const requireLogin = useCallback((action: () => void, message: string) => {
    if (user) return action();
    pending.current = action;
    open('gate', message);
  }, [user, open]);
  const runPending = useCallback(() => {
    const a = pending.current; pending.current = null;
    if (a) setTimeout(a, 150);
  }, []);

  // favorites live in the database (they follow the account to every device);
  // the browser keeps a copy so the hearts show at once
  const favUid = user?.id ?? null;
  useEffect(() => {
    if (!favUid) { setFavs(new Set()); return; }
    let alive = true;
    const local = [...new Set([...read<number[]>(`favs:${favUid}`, []), ...read<number[]>('favs', [])])];
    setFavs(new Set(local));
    loadFavs().then(async db => {
      // hearts saved in this browser before favorites moved to the database
      const missing = local.filter(id => !db.includes(id));
      const moved = (await Promise.all(missing.map(id => addFav(id).then(() => id, () => null)))).filter((x): x is number => x !== null);
      try { localStorage.removeItem('4rent:favs'); } catch { /* private mode */ }
      const all = [...db, ...moved];
      write(`favs:${favUid}`, all);
      if (alive) setFavs(new Set(all));
    }, () => { /* offline: keep the local copy */ });
    return () => { alive = false; };
  }, [favUid]);

  const favsRef = useRef(favs);
  favsRef.current = favs;
  const toggleFav = useCallback((id: number) => {
    requireLogin(() => {
      const uid = userRef.current?.id;
      const next = new Set(favsRef.current);
      const added = !next.has(id);
      if (added) next.add(id); else next.delete(id);
      setFavs(next);
      if (uid) write(`favs:${uid}`, [...next]);
      toast(added ? 'נשמר בפריטים שאהבתי' : 'הוסר מהפריטים שאהבתי');
      (added ? addFav(id) : removeFav(id)).catch(() => {
        setFavs(cur => { const back = new Set(cur); if (added) back.delete(id); else back.add(id); if (uid) write(`favs:${uid}`, [...back]); return back; });
        toast('לא הצלחנו לשמור. נסו שוב.');
      });
    }, 'כדי לשמור פריטים שאהבתם צריך להתחבר קודם.');
  }, [requireLogin, toast]);

  // notifications (the bell) and unread chats, live while signed in
  const uid = user?.id ?? null;
  const refreshInbox = useCallback(async () => {
    if (!uid) { setNotes([]); setChatUnread(0); return; }
    try {
      const [n, b] = await Promise.all([myNotes(), myBookings()]);
      setNotes(n);
      setChatUnread(b.filter(r => r.status !== 'requested').reduce((a, r) => a + r.unread, 0));
    } catch { /* offline: keep what we have */ }
  }, [uid]);
  useEffect(() => {
    if (!uid) { setNotes([]); setChatUnread(0); return; }
    refreshInbox();
    return watchMine(uid, refreshInbox);
  }, [uid, refreshInbox]);
  const unreadNotes = notes.filter(n => !n.read_at).length;
  const seenNotes = unreadNotes === 0;
  const markNotesSeen = useCallback(() => {
    setNotes(list => list.map(n => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
    markNotesRead().catch(() => {});
  }, []);

  // which items are free on the chosen dates
  useEffect(() => {
    if (!dates.start) { setFreeIds(null); return; }
    let cancelled = false;
    freeOnDates(items, source, dates.start, dates.end ?? dates.start).then(ids => { if (!cancelled) setFreeIds(ids); });
    return () => { cancelled = true; };
  }, [items, source, dates.start, dates.end]);

  // which items are free on the coming Friday–Saturday (for "פנוי בסופ״ש הקרוב" on cards)
  useEffect(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const fri = new Date(t); fri.setDate(t.getDate() + ((5 - t.getDay() + 7) % 7) - (t.getDay() === 6 ? 1 : 0));
    const sat = new Date(fri); sat.setDate(fri.getDate() + 1);
    let cancelled = false;
    freeOnDates(items, source, fri < t ? t : fri, sat).then(ids => { if (!cancelled) setWeekendFree(ids); });
    return () => { cancelled = true; };
  }, [items, source]);

  // distances are measured from the chosen locality, else from the device
  const origin = near ?? me;
  const distTo = useCallback((it: Item) => (origin ? km(origin, [it.lat, it.lon]) : null), [origin]);

  // filtering
  const filtersActive = cat !== 'all' || q.trim() !== '' || region !== '' || !!dates.start || moreCount(more) > 0;
  const passes = useCallback((it: Item, useWords: boolean) => {
      if (cat !== 'all' && it.categoryId !== cat) return false;
      if (region.startsWith('r:') && it.regionId !== region.slice(2)) return false;
      if (region.startsWith('c:') && (near ? km(near, [it.lat, it.lon]) > NEAR_KM : it.city !== region.slice(2))) return false;
      if (dates.start && freeIds && !freeIds.has(it.id)) return false;
      if (more.min !== null && it.price < more.min) return false;
      if (more.max !== null && it.price > more.max) return false;
      if (more.verified && !it.ownerVerified) return false;
      if (more.fast && !it.fast) return false;
      if (more.minRating !== null && (it.rating ?? 0) < more.minRating) return false;
      if (more.maxKm !== null && origin && km(origin, [it.lat, it.lon]) > more.maxKm) return false;
      const words = useWords ? q.trim().split(/\s+/).filter(Boolean) : [];
      if (words.length) {
        const hay = `${it.title} ${it.description ?? ''} ${CAT[it.categoryId].label} ${CAT[it.categoryId].words}`.toLowerCase();
        if (!words.every(w => matchesWord(hay, w))) return false;
      }
      return true;
  }, [cat, region, near, dates.start, freeIds, more, origin, q]);

  const pool = useMemo(() => {
    const list = items.filter(it => passes(it, true));
    const d = (it: Item) => (origin ? km(origin, [it.lat, it.lon]) : 0);
    const by: Record<SortBy, ((a: Item, b: Item) => number) | null> = {
      best: null,
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
      near: origin ? (a, b) => d(a) - d(b) : null,
      rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews,
    };
    const cmp = by[more.sort];
    if (cmp) return [...list].sort(cmp);
    // "מומלצים" with a search: the items that name what was searched come first,
    // then ones that only mention it in the description, then the rest of its category
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return list;
    const rank = (it: Item) => (words.every(w => matchesWord(it.title.toLowerCase(), w)) ? 0
      : words.every(w => matchesWord(`${it.title} ${it.description ?? ''}`.toLowerCase(), w)) ? 1 : 2);
    return [...list].sort((a, b) => rank(a) - rank(b));
  }, [items, passes, more.sort, origin, q]);

  // "פריטים נוספים שיכולים להתאים": the guessed categories, same place/dates/price, best first
  const relatedCats = useMemo(() => (q.trim() && cat === 'all' ? guessCategories(q, items) : []), [q, cat, items]);
  const related = useMemo(() => {
    if (!q.trim()) return [] as Item[];
    const inPool = new Set(pool.map(i => i.id));
    const cats = cat !== 'all' ? [cat] : relatedCats;
    if (!cats.length) return [];
    const d = (it: Item) => (origin ? km(origin, [it.lat, it.lon]) : 0);
    return items.filter(it => !inPool.has(it.id) && cats.includes(it.categoryId) && passes({ ...it }, false) && (cat === 'all' ? true : it.categoryId === cat))
      .sort((x, y) => (cats.indexOf(x.categoryId) - cats.indexOf(y.categoryId)) || ((y.rating ?? 0) - (x.rating ?? 0)) || d(x) - d(y))
      .slice(0, 12);
  }, [q, pool, cat, relatedCats, items, passes, origin]);
  const setPlace = useCallback((p: { value: string; near: LatLon | null }) => { setRegion(p.value); setNear(p.near); }, []);

  const clearFilters = useCallback(() => {
    setCat('all'); setQ(''); setRegion(''); setNear(null); setDates({ start: null, end: null }); setView('list'); setMore(NO_MORE);
  }, []);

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
    setDialogs(NO_DIALOGS);
    pending.current = null;
    if (pathname !== '/') router.push('/');
    toTop(smooth && pathname === '/');
  }, [clearFilters, pathname, router]);

  // after a search: show the results (from another page, go home first)
  const toResults = useCallback(() => {
    if (pathname !== '/') { router.push('/#items'); return; }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => document.getElementById('items')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }));
  }, [pathname, router]);

  const openItem = useCallback((id: number) => router.push(`/item/${id}`), [router]);

  return {
    source, items, addItem, pool, filtersActive, clearFilters, resetHome, toResults, openItem,
    cat, setCat, q, setQ, region, setRegion, near, setPlace, dates, setDates, view, setView, freeIds, setFreeIds, weekendFree, related, relatedCats,
    more, setMore, me, origin, distTo, locStatus, locate, dismissLocation,
    user, authReady, setAvatar, logout, refreshUser, requireLogin, runPending, favs, toggleFav, seenNotes, markNotesSeen,
    notes, unreadNotes, chatUnread, refreshInbox,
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
