'use client';
// What the renter gets by booking through 4Rent, shown in the item page's booking box:
//  - RentVsBuy: "לשכור במקום לקנות", only when the owner wrote what the item costs new
//    (items.new_price_agorot). It is the owner's estimate and says so.
//  - WhyHere: the four things the site really does (no insurance promise: there is none).
import type { Item } from '@/lib/data';
import { UNIT_LABEL } from '@/lib/data';
import { ils } from '@/lib/money';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

export function RentVsBuy({ it }: { it: Item }) {
  if (!it.newPrice || it.newPrice <= it.price) return null;
  return (
    <p className="book-buy">
      <Icon name="sparkle" />
      <span>לשכור במקום לקנות: לפי {it.ownerFirstName || 'המשכיר'}, פריט כזה חדש עולה כ-{ils(it.newPrice)}. כאן {ils(it.price)} {UNIT_LABEL[it.unit]}. <small>הערכה של המשכיר בלבד.</small></span>
    </p>
  );
}

export function WhyHere({ it }: { it: Item }) {
  const s = useStore();
  const owner = it.ownerFirstName || 'בעל הפריט';
  return (
    <section className="book-why" aria-labelledby="bookWhy">
      <h3 id="bookWhy">מה מקבלים כשמזמינים דרך 4Rent</h3>
      <ul>
        <li><Icon name="check" />לא משלמים כלום עד ש{owner} מאשר/ת שהפריט פנוי</li>
        <li><Icon name="camera" />המסירה מתועדת בתמונות משני הצדדים</li>
        <li><Icon name="star" />דירוג הדדי אחרי ההחזרה</li>
        <li><Icon name="help" /><span>משהו השתבש? <button type="button" className="link-btn" onClick={() => s.open('legal', 'contact')}>פונים אלינו</button> והתיעוד עוזר לברר מה קרה</span></li>
      </ul>
    </section>
  );
}
