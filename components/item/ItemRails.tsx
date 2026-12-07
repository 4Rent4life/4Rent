'use client';
// Rows of other listings under an item, all as the same cards as the results grid:
// "פריטים דומים" / "שוכרים לקחו גם" (ItemCards) and "פריטים נוספים של <owner>" (OwnerItems).
import { Card } from '@/components/listings/Card';
import type { Item } from '@/lib/data';

/** A titled row of other items (similar / rented together), at most four. */
export function ItemCards({ id, title, list }: { id: string; title: string; list: Item[] }) {
  return (
    <section className="item-more" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className="results-grid">
        {list.slice(0, 4).map(o => <Card key={o.id} it={o} />)}
      </ul>
    </section>
  );
}

/** The owner's other listings. */
export const OwnerItems = ({ owner, list }: { owner: string; list: Item[] }) =>
  <ItemCards id="moreTitle" title={`פריטים נוספים של ${owner}`} list={list} />;
