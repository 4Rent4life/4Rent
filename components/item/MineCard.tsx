'use client';
// The item page when the item is mine: no dates and no booking request, only what an owner
// needs here (the price renters see, how many looked, and links to edit it and to its requests).
import Link from 'next/link';
import { UNIT_LABEL, type Item } from '@/lib/data';
import { ils } from '@/lib/money';
import { Icon } from '@/components/ui/Icon';

export function MineCard({ it }: { it: Item }) {
  return (
    <aside className="book" aria-label="הפריט שלך">
      <div className="book-card mine-card">
        <p className="mine-tag"><Icon name="key" />זה הפריט שלך</p>
        <p className="book-price"><b>{ils(it.price)}</b> {UNIT_LABEL[it.unit]}</p>
        <p className="hint-sm">זה המחיר שהשוכרים רואים, כולל דמי השריון שלהם. המחיר שקבעת: {ils(it.ownerPrice)}.</p>
        <p className="mine-views"><Icon name="eye" />{it.views === 1 ? 'צפייה אחת במודעה' : `${it.views.toLocaleString('he-IL')} צפיות במודעה`}</p>
        <Link href={`/account/items?edit=${it.id}`} className="btn-primary wide"><Icon name="sliders" />עריכת פריט ותאריכים חסומים</Link>
        <Link href="/account/bookings" className="btn-ghost wide"><Icon name="inbox" />בקשות על הפריטים שלי</Link>
      </div>
    </aside>
  );
}
