// Owner insights: badges (lib/badges.ts), demand and price hints (lib/demand.ts), and the
// dates "להזמין שוב" picks (components/item/useAgain.ts).
import { describe, expect, it } from 'vitest';
import { earnedBadges, nextBadge, nextRenterBadge, renterBadges, renterLine } from '@/lib/badges';
import type { Item } from '@/lib/data';
import { demandByConcept, offersConcept, incomeHint, priceHint, priceVerdict } from '@/lib/demand';
import { firstFreeRun } from '@/components/item/useAgain';

const stats = (rentals: number, ratingAvg: number | null = null, ratingCount = 0, responseMin: number | null = null) => ({ rentals, ratingAvg, ratingCount, responseMin });

describe('badges', () => {
  it('a new owner has none and is told what is missing', () => {
    expect(earnedBadges(stats(0))).toEqual([]);
    expect(nextBadge(stats(3))?.missing).toBe('עוד 2 השכרות');
    expect(nextBadge(stats(4))?.missing).toBe('עוד השכרה אחת');
  });
  it('15 rentals replaces 5 rentals', () => {
    expect(earnedBadges(stats(16)).map(b => b.id)).toEqual(['rentals15']);
    expect(earnedBadges(stats(6)).map(b => b.id)).toEqual(['rentals5']);
  });
  it('rating needs 3 reviews of 4.8 or more', () => {
    expect(earnedBadges(stats(5, 5, 2)).some(b => b.id === 'rated')).toBe(false);
    expect(earnedBadges(stats(5, 4.8, 3)).some(b => b.id === 'rated')).toBe(true);
  });
  it('fast answers count only after a rental on the site', () => {
    expect(earnedBadges(stats(0, null, 0, 10))).toEqual([]);
    expect(earnedBadges(stats(1, null, 0, 45)).map(b => b.id)).toEqual(['fast']);
  });
});

describe('demand near the owner', () => {
  const row = (words: string, searches: number, unanswered = 0) => ({ words, category_id: null, searches, unanswered, area: 'מודיעין' });
  it('merges word forms of the same thing and keeps the most searched word', () => {
    const d = demandByConcept([row('מקדחות', 3, 1), row('מקדחה', 9, 4), row('אוהל', 6)]);
    expect(d[0]).toMatchObject({ label: 'מקדחה', searches: 12, unanswered: 5 });
    expect(d[1].label).toBe('אוהל');
  });
  it('leaves offensive searches out, with or without a Hebrew prefix, but keeps ordinary words', () => {
    const d = demandByConcept([row('מניאק', 9), row('בחרא', 5), row('buy FUCK now', 4), row('כוס זכוכית', 3), row('סקסופון', 2), row('אוהל', 1)]);
    expect(d.map(x => x.label)).toEqual(['כוס זכוכית', 'סקסופון', 'אוהל']);
  });
  it('knows when the owner already offers it', () => {
    const [drill] = demandByConcept([row('מקדחה', 5)]);
    expect(offersConcept(['מקדחה רוטטת בוש'], drill)).toBe(true);
    expect(offersConcept(['אוהל ל-4'], drill)).toBe(false);
  });
});

describe('price hint', () => {
  const item = (id: number, title: string, ownerPrice: number, lat = 31.9, unit: Item['unit'] = 'day') =>
    ({ id, title, ownerPrice, unit, lat, lon: 35.0, categoryId: 'tools' }) as Item;
  it('median of similar items nearby, none under three', () => {
    const me = item(1, 'מקדחה', 80);
    const near = [item(2, 'מקדחה רוטטת', 40), item(3, 'מקדחת בוש', 50), item(4, 'מקדחה', 70)];
    expect(priceHint(me, [me, ...near])).toEqual({ median: 50, count: 3 });
    expect(priceHint(me, [me, ...near.slice(0, 2)])).toBeNull();
    expect(priceHint(me, [me, ...near, item(5, 'מקדחה', 10, 33)])).toEqual({ median: 50, count: 3 });   // 120 km away
    expect(priceHint(me, [me, ...near, item(6, 'מקדחה', 10, 31.9, 'week')])).toEqual({ median: 50, count: 3 });   // other unit
  });
  it('says how the price sits', () => {
    expect(priceVerdict(80, 50)).toBe('גבוה מהמקובל באזור');
    expect(priceVerdict(52, 50)).toBe('בטווח המקובל באזור');
    expect(priceVerdict(30, 50)).toBe('נמוך מהמקובל באזור');
  });
});

describe('income estimate in the publish form', () => {
  const item = (id: number, title: string, ownerPrice: number, rentals30?: number, photos?: string[]) =>
    ({ id, title, ownerPrice, unit: 'day', lat: 31.9, lon: 35.0, categoryId: 'tools', rentals30, photos }) as Item;
  const draft = { id: -1, title: 'מקדחה', categoryId: 'tools', unit: 'day' as const, lat: 31.9, lon: 35.0 };
  it('averages real rentals of the last 30 days over similar listings', () => {
    const near = [item(2, 'מקדחה', 40, 2), item(3, 'מקדחה', 50, 1), item(4, 'מקדחה', 70, 0)];
    expect(incomeHint(draft, near)).toEqual({ median: 50, count: 3, perMonth: 1 });
  });
  it('no rentals means no income line, too few listings means nothing', () => {
    expect(incomeHint(draft, [item(2, 'מקדחה', 40, 0), item(3, 'מקדחה', 50, 0), item(4, 'מקדחה', 70, 0)])?.perMonth).toBe(0);
    expect(incomeHint(draft, [item(2, 'מקדחה', 40, 3), item(3, 'מקדחה', 50, 3)])).toBeNull();
  });
  it('demo listings never count', () => {
    const demo = item(9, 'אוהל משפחתי ל-6 אנשים', 10, 9);
    expect(priceHint({ ...draft, title: 'אוהל' }, [demo, demo, demo])).toBeNull();
  });
});

describe('renter record', () => {
  const rec = (rentals: number, ratingAvg: number | null = null, ratingCount = 0) => ({ rentals, ratingAvg, ratingCount });
  it('one line for the owner', () => {
    expect(renterLine(undefined)).toBeNull();
    expect(renterLine(rec(0))).toBeNull();
    expect(renterLine(rec(1))).toBe('השכרה אחת באתר');
    expect(renterLine(rec(3, 4.9, 2))).toBe('3 השכרות באתר · דירוג 4.9 מ-2 ביקורות');
  });
  it('badges and the next one', () => {
    expect(renterBadges(rec(4))).toEqual([]);
    expect(nextRenterBadge(rec(4))?.missing).toBe('עוד השכרה אחת');
    expect(renterBadges(rec(5, 4.9, 3)).map(b => b.id)).toEqual(['renter5', 'renterRated']);
    expect(nextRenterBadge(rec(5, 4.9, 3))).toBeNull();
  });
});

describe('להזמין שוב', () => {
  const from = new Date(2026, 11, 5);
  it('picks the first free run of the same length from tomorrow', () => {
    expect(firstFreeRun(new Set(), 3, from)).toEqual(new Date(2026, 11, 6));
    expect(firstFreeRun(new Set(['2026-12-07']), 3, from)).toEqual(new Date(2026, 11, 8));
  });
});
