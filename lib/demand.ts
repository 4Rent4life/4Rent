// What owners are shown about their market, as pure functions:
//  - demandByConcept: searches near the owner, merged by kind of thing ("מקדחה" + "מקדחות")
//  - priceHint / incomeHint: what similar real listings nearby ask, and how often they were rented
import type { Item } from './data';
import { km } from './geo';
import { isDemoItem } from './photos';
import { isOffensive } from './offensive';
import { conceptsOf, conceptsOfWord } from './related';

export type DemandRow = { words: string; category_id: string | null; searches: number; unanswered: number; area: string | null };
export type Demand = { label: string; searches: number; unanswered: number; concept: string | null };

/** Searches merged by concept, the most searched word as the label, most searched first. Offensive words are left out. */
export function demandByConcept(rows: DemandRow[]): Demand[] {
  const groups = new Map<string, Demand & { top: number }>();
  for (const r of rows) {
    if (isOffensive(r.words)) continue;
    const concept = conceptsOfWord(r.words)[0]?.id ?? null;
    const key = concept ?? `w:${r.words}`;
    const g = groups.get(key);
    if (!g) { groups.set(key, { label: r.words, searches: r.searches, unanswered: r.unanswered, concept, top: r.searches }); continue; }
    g.searches += r.searches; g.unanswered += r.unanswered;
    if (r.searches > g.top) { g.top = r.searches; g.label = r.words; }
  }
  return [...groups.values()].map(({ top: _, ...d }) => d).sort((a, b) => b.searches - a.searches || a.label.localeCompare(b.label));
}

/** Does one of these titles already offer this kind of thing? */
export const offersConcept = (titles: string[], d: Demand) =>
  titles.some(t => (d.concept ? conceptsOf({ title: t }).includes(d.concept) : t.includes(d.label)));

export const NEAR_PRICE_KM = 25;

type Draft = Pick<Item, 'id' | 'title' | 'description' | 'categoryId' | 'unit' | 'lat' | 'lon'>;

/** Real listings like this one (same kind of thing, same unit) within 25 km; demo items never count. */
const similarNearby = (it: Draft, all: Item[]) => {
  const mine = conceptsOf(it);
  return all.filter(x => x.id !== it.id && x.unit === it.unit && !isDemoItem(x)
    && (mine.length ? conceptsOf(x).some(c => mine.includes(c)) : x.categoryId === it.categoryId)
    && km([it.lat, it.lon], [x.lat, x.lon]) <= NEAR_PRICE_KM);
};

/** Median owner price of similar listings nearby; null under 3 (too few to say anything). */
export function priceHint(it: Draft, all: Item[]): { median: number; count: number } | null {
  const similar = similarNearby(it, all);
  if (similar.length < 3) return null;
  const p = similar.map(x => x.ownerPrice).sort((a, b) => a - b);
  const mid = Math.floor(p.length / 2);
  return { median: Math.round(p.length % 2 ? p[mid] : (p[mid - 1] + p[mid]) / 2), count: p.length };
}

/** The price hint plus how often similar listings were really rented in the last 30 days
 *  (average per listing, one decimal). perMonth is 0 when none was rented: no estimate then. */
export function incomeHint(it: Draft, all: Item[]): { median: number; count: number; perMonth: number } | null {
  const hint = priceHint(it, all);
  if (!hint) return null;
  const known = similarNearby(it, all).filter(x => x.rentals30 !== undefined);
  const perMonth = known.length ? Math.round((known.reduce((a, x) => a + (x.rentals30 ?? 0), 0) / known.length) * 10) / 10 : 0;
  return { ...hint, perMonth };
}

/** How the owner's price sits against the median: a short phrase for the owner. */
export const priceVerdict = (price: number, median: number) =>
  price > median * 1.25 ? 'גבוה מהמקובל באזור' : price < median * 0.8 ? 'נמוך מהמקובל באזור' : 'בטווח המקובל באזור';
