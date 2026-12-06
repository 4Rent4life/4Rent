// Search suggestions while typing "מה מחפשים": names of items that are on the site now, like a
// phone keyboard's word suggestions. Pure function (tests/suggest.test.ts).
import type { Item } from './data';

const norm = (s: string) => s.toLowerCase().replace(/[״"׳'()\-–,.:;!?]/g, ' ').replace(/\s+/g, ' ').trim();

/** Up to `max` distinct item names that start with what was typed, or have a word that does. */
export function suggestTitles(typed: string, items: Pick<Item, 'title'>[], max = 3): string[] {
  const q = norm(typed);
  if (q.length < 2) return [];
  const seen = new Set<string>(), starts: string[] = [], words: string[] = [];
  for (const it of items) {
    const t = norm(it.title);
    if (!t || t === q || seen.has(t)) continue;
    seen.add(t);
    if (t.startsWith(q)) starts.push(it.title.trim());
    else if (` ${t}`.includes(` ${q}`)) words.push(it.title.trim());
  }
  const byLength = (a: string, b: string) => a.length - b.length || a.localeCompare(b, 'he');
  return [...starts.sort(byLength), ...words.sort(byLength)].slice(0, max);
}
