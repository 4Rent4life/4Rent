'use client';
// In the publish form, under the price: what similar listings nearby ask, and an income
// estimate from how often they were really rented in the last 30 days. Real numbers only;
// nothing is shown when there are fewer than 3 similar listings, and no income line when none
// was rented. Always labelled as an estimate.
import { incomeHint } from '@/lib/demand';
import { UNIT_LABEL, type PriceUnit } from '@/lib/data';
import { ils, split } from '@/lib/money';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

const ONE: Record<PriceUnit, string> = { day: 'ליום אחד', weekend: 'לסופ״ש אחד', week: 'לשבוע אחד', event: 'לאירוע אחד' };

export function PriceEstimate({ title, cat, unit, at, price }: {
  title: string; cat: string; unit: PriceUnit; at: { lat: number; lon: number } | null; price: number;
}) {
  const s = useStore();
  if (!at || title.trim().length < 3) return null;
  const h = incomeHint({ id: -1, title, categoryId: cat, unit, lat: at.lat, lon: at.lon }, s.items);
  if (!h) return null;
  const base = price >= 20 ? price : h.median;
  const monthly = split(base).rest * h.perMonth;
  const times = h.perMonth === 1 ? 'פעם אחת' : `${h.perMonth.toLocaleString('he-IL')} פעמים`;
  return (
    <div className="ins-price-hint" aria-live="polite">
      <Icon name="sparkle" />
      <div>
        <p><b>הערכה בלבד.</b> {h.count} פריטים דומים באזור מתפרסמים בדרך כלל ב-{ils(h.median)} {UNIT_LABEL[unit]}.</p>
        {h.perMonth > 0 && (
          <p>בחודש האחרון כל אחד מהם הושכר בממוצע {times}. אם גם שלך יושכר כך, {ONE[unit]} בכל פעם, {price >= 20 ? 'במחיר שקבעת' : 'במחיר הזה'} תקבלו כ-{ils(Math.round(monthly))} בחודש, אחרי דמי השריון.</p>
        )}
        <p className="hint-sm">החישוב מבוסס על מודעות והשכרות אמיתיות באתר. זו לא התחייבות, וההכנסה בפועל יכולה להיות שונה.</p>
      </div>
    </div>
  );
}
