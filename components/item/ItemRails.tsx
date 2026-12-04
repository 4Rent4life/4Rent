'use client';
// Rows of other listings under an item: "פריטים דומים" / "שוכרים לקחו גם" (MiniRail) and
// "עוד פריטים של <owner>" (OwnerItems).
import Link from 'next/link';
import { CAT, UNIT_LABEL, type Item } from '@/lib/data';
import { ils } from '@/lib/money';
import { itemPhoto } from '@/lib/photos';
import { Icon } from '@/components/ui/Icon';

/** The item's photo at the given width, or its category icon when it has none. */
function Thumb({ it, w }: { it: Item; w: number }) {
  const src = itemPhoto(it, w);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" loading="lazy" />
    : <span className={`ph ${CAT[it.categoryId].media}`}><Icon name={CAT[it.categoryId].icon} /></span>;
}

/** A short horizontal row of other items (similar / rented together). */
export function MiniRail({ id, title, list }: { id: string; title: string; list: Item[] }) {
  return (
    <section className="item-more mini-rail" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul>
        {list.map(o => (
          <li key={o.id}><Link href={`/item/${o.id}`}><Thumb it={o} w={300} />
            <span><b>{o.title}</b><small>{ils(o.price)} {UNIT_LABEL[o.unit]} · {o.city}</small></span></Link></li>
        ))}
      </ul>
    </section>
  );
}

/** The owner's other listings. */
export function OwnerItems({ owner, list }: { owner: string; list: Item[] }) {
  return (
    <section className="item-more" aria-labelledby="moreTitle">
      <h2 id="moreTitle">עוד פריטים של {owner}</h2>
      <ul>
        {list.map(o => (
          <li key={o.id}><Link href={`/item/${o.id}`}><Thumb it={o} w={200} />
            <span><b>{o.title}</b><small>{ils(o.price)} {UNIT_LABEL[o.unit]}</small></span></Link></li>
        ))}
      </ul>
    </section>
  );
}
