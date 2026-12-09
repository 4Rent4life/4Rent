// Search: which listings match what was typed and chosen, and in what order.
//
// Pure functions only (no React, no browser): the store (lib/store/) calls them with the
// current filters, and the unit tests (tests/search.test.ts) call them directly.
//
//   matchesWord     – does one search word appear in a text (forms, synonyms, one typo)
//   guessCategories – which categories a search is probably about ("טיסן" → צילום ורחפנים)
//   passesFilters   – does a listing pass every chosen filter
//   orderResults    – the results in the chosen sort (or "מומלצים": title matches first)
//   relatedResults  – "פריטים נוספים שיכולים להתאים" from the guessed categories
import { CAT, type Item } from './data';
import { km, type LatLon } from './geo';
import { conceptCategory, conceptsOfWord, synonymsOf } from './related';

/** A chosen locality shows the listings within this distance of it. */
export const NEAR_KM = 15;

// ---------------------------------------------------------------------------
// "מסננים נוספים"
// ---------------------------------------------------------------------------
export type SortBy = 'best' | 'price-asc' | 'price-desc' | 'near' | 'rating';
export type MoreFilters = {
  min: number | null; max: number | null; maxKm: number | null;
  verified: boolean; fast: boolean; minRating: number | null; sort: SortBy;
};
export const NO_MORE: MoreFilters = { min: null, max: null, maxKm: null, verified: false, fast: false, minRating: null, sort: 'best' };
/** How many of the extra filters are on (the number on the "מסננים נוספים" button). */
export const moreCount = (m: MoreFilters) =>
  [m.min !== null || m.max !== null, m.maxKm !== null, m.verified, m.fast, m.minRating !== null, m.sort !== 'best']
    .filter(Boolean).length;

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------
// A word also matches its plural/feminine form and a few everyday synonyms
// ("מקדחה" finds "מקדח" and "מברגה", "אוהלים" finds "אוהל"). The bigger list of
// meanings lives in lib/related.ts (CONCEPTS).
const SYNONYMS: Record<string, string[]> = {
  מקדחה: ['מקדח', 'מברגה', 'דריל'], מברגה: ['מקדחה', 'מקדח'], אוהל: ['טנט'], סקי: ['סנובורד', 'שלג', 'גלישה'],
  מצלמה: ['קנון', 'ניקון', 'סוני', 'גופרו', 'camera'], רמקול: ['בידורית', 'jbl', 'מגבר'], עגלה: ['טיולון', 'עגלת'],
  אופניים: ['אופני', 'קורקינט'], רחפן: ['dji', 'drone'], מזוודה: ['טרולי', 'מזוודות'], שולחן: ['שולחנות'], כיסא: ['כיסאות'],
};

/** Drops a common Hebrew ending (ים / ות / ה / ת) from words longer than 3 letters. */
const stem = (w: string) => (w.length > 3 ? w.replace(/(ים|ות|ה|ת)$/u, '') : w);

/** Every form a search word may take in a listing: itself, its stem and its synonyms. */
export const wordForms = (w: string) => {
  const l = w.toLowerCase();
  return [...new Set([l, stem(l), ...(SYNONYMS[l] ?? []), ...(SYNONYMS[stem(l)] ?? []), ...synonymsOf(l)])];
};

/** One typo forgiven between two words of 4+ letters ("מצלמא" ≈ "מצלמה"). */
export const near1 = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
};

/**
 * Does one search word appear in `hay` (lower-case text)? Any of its forms counts.
 * With `title`, words of 5+ letters may also match a title word with one typo.
 */
export const matchesWord = (hay: string, w: string, title?: string) =>
  wordForms(w).some(f => f && hay.includes(f))
  || (!!title && w.length >= 5 && title.split(/[\s,.:;()\-–]+/).some(t => near1(t, w.toLowerCase())));

const words = (q: string) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);

// ---------------------------------------------------------------------------
// Query understanding
// ---------------------------------------------------------------------------
/**
 * Categories a search is probably about, best first (empty when we can't tell). Scores what
 * the words mean (concepts), category names, and the categories of listings whose titles
 * name the thing; keeps the top one or two.
 */
export function guessCategories(q: string, items: Item[]): string[] {
  const ws = words(q);
  if (!ws.length) return [];
  const score = new Map<string, number>();
  const add = (cat: string | undefined, n: number) => { if (cat && cat !== 'all') score.set(cat, (score.get(cat) ?? 0) + n); };
  for (const w of ws) for (const c of conceptsOfWord(w)) add(conceptCategory(c.id), 4);
  for (const c of Object.values(CAT)) {
    const label = c.label.toLowerCase();
    if (ws.some(w => w.length > 2 && (label.includes(w) || label.includes(stem(w))))) add(c.id, 3);
  }
  // categories of items whose TITLES name the thing (exact forms only, no typo guessing)
  for (const it of items) {
    const title = it.title.toLowerCase();
    if (ws.every(w => wordForms(w).some(f => f.length > 2 && title.includes(f)))) add(it.categoryId, 1);
  }
  const best = [...score.entries()].sort((x, y) => y[1] - x[1]);
  if (!best.length || best[0][1] < 2) return [];
  return best.filter(([, n]) => n >= best[0][1] * 0.6).slice(0, 2).map(([c]) => c);
}

// ---------------------------------------------------------------------------
// Filtering and order
// ---------------------------------------------------------------------------
/** Everything the visitor chose, plus the facts the filters need. */
export type SearchState = {
  cat: string;                       // 'all' or a category id
  q: string;                         // the typed words
  region: string;                    // '' | 'r:<region id>' | 'c:<locality>'
  near: LatLon | null;               // the chosen locality's position
  origin: LatLon | null;             // where distances are measured from (locality, else device)
  datesChosen: boolean;
  freeIds: Set<number> | null;       // listings free on the chosen dates (null = still loading)
  more: MoreFilters;
};

/** Does a listing pass every filter? With useWords false, the typed words are ignored. */
export function passesFilters(it: Item, s: SearchState, useWords = true): boolean {
  const { more, origin } = s;
  if (s.cat !== 'all' && it.categoryId !== s.cat) return false;
  if (s.region.startsWith('r:') && it.regionId !== s.region.slice(2)) return false;
  if (s.region.startsWith('c:')
    && (s.near ? km(s.near, [it.lat, it.lon]) > NEAR_KM : it.city !== s.region.slice(2))) return false;
  if (s.datesChosen && s.freeIds && !s.freeIds.has(it.id)) return false;
  if (more.min !== null && it.price < more.min) return false;
  if (more.max !== null && it.price > more.max) return false;
  if (more.verified && !it.ownerVerified) return false;
  if (more.fast && !it.fast) return false;
  if (more.minRating !== null && (it.rating ?? 0) < more.minRating) return false;
  if (more.maxKm !== null && origin && km(origin, [it.lat, it.lon]) > more.maxKm) return false;
  const ws = useWords ? s.q.trim().split(/\s+/).filter(Boolean) : [];
  if (ws.length) {
    const c = CAT[it.categoryId];
    const hay = `${it.title} ${it.description ?? ''} ${c.label} ${c.words}`.toLowerCase();
    const title = it.title.toLowerCase();
    if (!ws.every(w => matchesWord(hay, w, title))) return false;
  }
  return true;
}

const distFrom = (origin: LatLon | null) => (it: Item) => (origin ? km(origin, [it.lat, it.lon]) : 0);

/**
 * The matching listings in the chosen order. "מומלצים" (best) with typed words: listings that
 * name what was searched come first, then ones that only mention it in the description.
 */
export function orderResults(list: Item[], sort: SortBy, q: string, origin: LatLon | null): Item[] {
  const d = distFrom(origin);
  const by: Record<SortBy, ((a: Item, b: Item) => number) | null> = {
    best: null,
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    near: origin ? (a, b) => d(a) - d(b) : null,
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews,
  };
  const cmp = by[sort];
  if (cmp) return [...list].sort(cmp);
  const ws = words(q);
  if (!ws.length) return list;
  const rank = (it: Item) => {
    const title = it.title.toLowerCase();
    if (ws.every(w => matchesWord(title, w, title))) return 0;
    if (ws.every(w => matchesWord(`${it.title} ${it.description ?? ''}`.toLowerCase(), w))) return 1;
    return 2;
  };
  return [...list].sort((a, b) => rank(a) - rank(b));
}

/**
 * "פריטים נוספים שיכולים להתאים": up to 12 listings from the chosen or guessed categories that
 * passed every filter except the words and are not already in the results. Best rated first.
 */
export function relatedResults(items: Item[], results: Item[], s: SearchState, guessed: string[]): Item[] {
  if (!s.q.trim()) return [];
  const inResults = new Set(results.map(i => i.id));
  const cats = s.cat !== 'all' ? [s.cat] : guessed;
  if (!cats.length) return [];
  const d = distFrom(s.origin);
  return items
    .filter(it => !inResults.has(it.id) && cats.includes(it.categoryId) && passesFilters(it, s, false))
    .sort((x, y) => (cats.indexOf(x.categoryId) - cats.indexOf(y.categoryId))
      || ((y.rating ?? 0) - (x.rating ?? 0)) || d(x) - d(y))
    .slice(0, 12);
}
