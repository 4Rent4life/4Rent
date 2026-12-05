'use client';
// "הפריטים שלי" list: each listing with its status, what it brought in, interest (views,
// hearts, requests), how its price compares with similar items nearby, and its actions
// (עריכת מחיר, pause / restore, remove).
import Link from 'next/link';
import { whenShort, type BookingRow } from '@/lib/booking';
import type { MyItem } from '@/lib/bookings-client';
import { priceVerdict } from '@/lib/demand';
import type { ItemStats } from '@/lib/insights';
import { itemPhoto } from '@/lib/photos';
import { Icon } from '@/components/ui/Icon';
import { itemsText } from '@/lib/hebrew';
import { UNIT_SHORT } from './PriceDialog';

const ITEM_STATUS: Record<MyItem['status'], { label: string; tone: 'ok' | 'wait' | 'bad' }> = {
  active: { label: 'מפורסם', tone: 'ok' }, paused: { label: 'מושהה', tone: 'wait' }, draft: { label: 'טיוטה', tone: 'wait' },
  pending_review: { label: 'בבדיקה', tone: 'wait' }, rejected: { label: 'נדחה', tone: 'bad' }, removed: { label: 'הוסר', tone: 'bad' },
};

type Hint = { median: number; count: number };

export function ItemsList({ items, bookings, stats, hints, acting, onAction, onPublish, onPrice }: {
  items: MyItem[]; bookings: BookingRow[]; stats: Map<number, ItemStats>; hints: Map<number, Hint>; acting: number | null;
  onAction: (it: MyItem, to: 'active' | 'paused' | 'removed') => void; onPublish: () => void; onPrice: (it: MyItem) => void;
}) {
  if (!items.length) return (
    <div className="bk-empty">
      <span className="bk-empty-ic"><Icon name="key" /></span>
      <h2>עוד לא פרסמת פריטים</h2>
      <p>יש לך משהו שעומד בבית? פרסמו אותו, והוא יופיע כאן ובאתר.</p>
      <button type="button" className="btn-primary" onClick={onPublish}><Icon name="plus" />פרסום פריט</button>
    </div>
  );
  return (
    <>
      <div className="my-items-head">
        <h2 className="bk-sub">{itemsText(items.length)}</h2>
        <button type="button" className="btn-ghost sm" onClick={onPublish}><Icon name="plus" />פריט חדש</button>
      </div>
      <ul className="bk-list my-items">
        {items.map(it => {
          const st = ITEM_STATUS[it.status];
          const reqs = bookings.filter(b => b.item_id === it.id);
          const waiting = reqs.filter(b => b.status === 'requested').length;
          const live = reqs.filter(b => ['approved', 'paid', 'picked_up'].includes(b.status)).length;
          const photo = it.cover ?? itemPhoto({ title: it.title }, 160);
          const busy = acting === -it.id;
          const m = stats.get(it.id), hint = hints.get(it.id), price = it.price_agorot / 100;
          return (
            <li key={it.id} className={`bk-row${it.status !== 'active' ? ' dim' : ''}`}>
              <Link href={`/item/${it.id}`} className="bk-main" aria-label={`${it.title}, ${st.label}, ₪${price} ${UNIT_SHORT[it.price_unit] ?? ''}`}>
                <span className="bk-thumb">
                  {photo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={photo} alt="" loading="lazy" />
                    : <Icon name="key" />}
                </span>
                <span className="bk-txt">
                  <span className="bk-top"><b>{it.title}</b><small>{whenShort(it.created_at)}</small></span>
                  <span className="bk-item">₪{price.toLocaleString('he-IL')} {UNIT_SHORT[it.price_unit] ?? ''}{it.city ? ` · ${it.city}` : ''}</span>
                  <span className="bk-meta">
                    <span className={`bk-pill ${st.tone}`}>{st.label}</span>
                    {m && m.earned_agorot > 0 && <span className="mi-stat earn">הכניס ₪{(m.earned_agorot / 100).toLocaleString('he-IL')}{m.rentals > 1 ? ` מ-${m.rentals} השכרות` : ''}</span>}
                    <span className="mi-stat"><Icon name="eye" />{it.views.toLocaleString('he-IL')} צפיות{m?.views_week ? ` (${m.views_week} השבוע)` : ''}</span>
                    {!!m?.favorites && <span className="mi-stat"><Icon name="heart" />{m.favorites} שמרו</span>}
                    {waiting > 0 && <span className="mi-stat hot"><Icon name="inbox" />{waiting} מחכות לתשובה</span>}
                    {live > 0 && <span className="mi-stat"><Icon name="check" />{live} מאושרות</span>}
                  </span>
                  {hint && (
                    <span className="mi-hint">דומים באזור: ₪{hint.median.toLocaleString('he-IL')} {UNIT_SHORT[it.price_unit] ?? ''} · המחיר שלך {priceVerdict(price, hint.median)}</span>
                  )}
                </span>
              </Link>
              <div className="bk-actions">
                {it.status !== 'removed' && <button type="button" className="btn-ghost sm" disabled={busy} onClick={() => onPrice(it)}>עריכת מחיר</button>}
                {it.status === 'active' && <button type="button" className="btn-ghost sm" disabled={busy} onClick={() => onAction(it, 'paused')}>השהיה</button>}
                {it.status === 'paused' && <button type="button" className="btn-primary sm" disabled={busy} onClick={() => onAction(it, 'active')}>החזרה לאתר</button>}
                <button type="button" className="link-btn danger" disabled={busy} onClick={() => onAction(it, 'removed')}>הסרה</button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
