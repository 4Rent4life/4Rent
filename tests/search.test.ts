// Search (lib/search.ts): word forms, synonyms, typos, category guessing, filters and order.
// Runs against the demo listings (lib/data.ts DEMO_ITEMS), the same ones as supabase/seed.sql.
import { describe, expect, it } from 'vitest';
import { DEMO_ITEMS } from '@/lib/data';
import {
  NO_MORE, guessCategories, matchesWord, moreCount, near1, orderResults, passesFilters, relatedResults,
  wordForms, type SearchState,
} from '@/lib/search';

const base: SearchState = {
  cat: 'all', q: '', region: '', near: null, origin: null, datesChosen: false, freeIds: null, more: NO_MORE,
};
const search = (s: Partial<SearchState>) => {
  const st = { ...base, ...s };
  return orderResults(DEMO_ITEMS.filter(it => passesFilters(it, st)), st.more.sort, st.q, st.origin);
};

describe('words', () => {
  it('a plural finds the singular ("אוהלים" → "אוהל")', () => {
    expect(matchesWord('אוהל משפחתי ל-6', 'אוהלים')).toBe(true);
  });
  it('everyday synonyms ("מקדחה" also means "מברגה")', () => {
    expect(wordForms('מקדחה')).toContain('מברגה');
  });
  it('one typo is forgiven in words of 4+ letters, not more', () => {
    expect(near1('מצלמא', 'מצלמה')).toBe(true);
    expect(near1('מצלאא', 'מצלמה')).toBe(false);
    expect(near1('אהל', 'אוהל')).toBe(false);          // too short
  });
  it('typos only count against the title, for words of 5+ letters', () => {
    expect(matchesWord('מצלמה דיגיטלית', 'מצלמא', 'מצלמה דיגיטלית')).toBe(true);
    expect(matchesWord('מצלמה דיגיטלית', 'מצלמא')).toBe(false);
  });
});

describe('guessCategories', () => {
  it('"טיסן" is about drones → צילום ורחפנים', () => {
    expect(guessCategories('טיסן', DEMO_ITEMS)[0]).toBe('photo');
  });
  it('"אוהל" → camping', () => {
    expect(guessCategories('אוהל', DEMO_ITEMS)[0]).toBe('camping');
  });
  it('nothing for an empty or meaningless search', () => {
    expect(guessCategories('', DEMO_ITEMS)).toEqual([]);
    expect(guessCategories('קקקקק', DEMO_ITEMS)).toEqual([]);
  });
});

describe('filters', () => {
  it('a category shows only its listings', () => {
    const r = search({ cat: 'camping' });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every(it => it.categoryId === 'camping')).toBe(true);
  });
  it('price range uses the price renters see', () => {
    const r = search({ more: { ...NO_MORE, min: 50, max: 100 } });
    expect(r.every(it => it.price >= 50 && it.price <= 100)).toBe(true);
  });
  it('dates: only listings free on them (once known)', () => {
    const free = new Set([DEMO_ITEMS[0].id]);
    expect(search({ datesChosen: true, freeIds: free }).map(it => it.id)).toEqual([DEMO_ITEMS[0].id]);
    expect(search({ datesChosen: true, freeIds: null }).length).toBe(DEMO_ITEMS.length);   // still loading
  });
  it('a region shows only its listings', () => {
    const r = search({ region: 'r:dan' });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every(it => it.regionId === 'dan')).toBe(true);
  });
  it('counts the extra filters that are on', () => {
    expect(moreCount(NO_MORE)).toBe(0);
    expect(moreCount({ ...NO_MORE, min: 10, verified: true, sort: 'rating' })).toBe(3);
  });
});

describe('order', () => {
  it('cheapest first', () => {
    const r = search({ more: { ...NO_MORE, sort: 'price-asc' } });
    expect(r.map(it => it.price)).toEqual([...r.map(it => it.price)].sort((a, b) => a - b));
  });
  it('"מומלצים" with words: listings that name the thing in the title come first', () => {
    const r = search({ q: 'אוהל' });
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].title).toContain('אוהל');
  });
});

describe('related results', () => {
  it('come from the guessed category and never repeat a result', () => {
    const st = { ...base, q: 'טיסן' };
    const results = search(st);
    const rel = relatedResults(DEMO_ITEMS, results, st, guessCategories(st.q, DEMO_ITEMS));
    expect(rel.every(it => it.categoryId === 'photo')).toBe(true);
    expect(rel.some(it => results.includes(it))).toBe(false);
  });
  it('nothing without typed words', () => {
    expect(relatedResults(DEMO_ITEMS, [], base, ['photo'])).toEqual([]);
  });
});
