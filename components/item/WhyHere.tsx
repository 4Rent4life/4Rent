'use client';
// The item page's booking box: how renting works and what the renter gets by booking through
// 4Rent, only what the site really does (no insurance promise: there is none).
import type { Item } from '@/lib/data';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

export function WhyHere({ it }: { it: Item }) {
  const s = useStore();
  const owner = it.ownerFirstName || 'בעל הפריט';
  return (
    <section className="book-why" aria-labelledby="bookWhy">
      <h3 id="bookWhy">מה מקבלים כשמזמינים דרך 4Rent</h3>
      <ul>
        <li><Icon name="check" />בוחרים תאריכים ושולחים בקשה. לא משלמים כלום עד ש{owner} מאשר/ת שהפריט פנוי</li>
        <li><Icon name="lock" />משלמים באתר את דמי השריון, ומקבלים טלפון וכתובת איסוף</li>
        <li><Icon name="camera" />המסירה מתועדת בתמונות משני הצדדים</li>
        <li><Icon name="cal" />את היתרה משלמים ל{owner} באיסוף</li>
        <li><Icon name="star" />לאחר החזרת הפריט מדרגים זה את זה</li>
        <li><Icon name="help" /><span>משהו השתבש? <button type="button" className="link-btn" onClick={() => s.open('legal', 'contact')}>פונים אלינו</button> והתיעוד עוזר לברר מה קרה</span></li>
      </ul>
    </section>
  );
}
