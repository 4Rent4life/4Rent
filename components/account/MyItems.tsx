'use client';
// "המודעות שלי" list: one card per listing. Photo with its status, name and price, the numbers
// that matter (views, hearts, requests) as small tiles, money it brought in, requests waiting
// for an answer, how the price compares nearby, and the actions (עריכת פריט, pause / restore,
// remove).
import Link from 'next/link';
import type { BookingRow } from '@/lib/booking';
import type { MyItem } from '@/lib/bookings-client';
import { priceVerdict } from '@/lib/demand';
import type { ItemStats } from '@/lib/insights';
import { itemPhoto } from '@/lib/photos';
import { sizedPhoto } from '@/lib/photo-sizes';
import { Icon } from '@/components/ui/Icon';
import { itemsText } from '@/lib/hebrew';
import { UNIT_SHORT } from './EditItemDialog';

const ITEM_STATUS: Record<MyItem['status'], { label: string; tone: 'ok' | 'wait' | 'bad' }> = {
  active: { label: 'באוויר', tone: 'ok' }, paused: { label: 'מושהה', tone: 'wait' }, draft: { label: 'טיוטה', tone: 'wait' },
  pending_review: { label: 'בבדיקה', tone: 'wait' }, rejected: { label: 'נדחה', tone: 'bad' }, removed: { label: 'הוסר', tone: 'bad' },
};

type Hint = { median: number; count: number };
const num = (n: number) => n.toLocaleString('he-IL');

export function ItemsList({ items, bookings, stats, hints, acting, onAction, onPublish, onEdit }: {
  items: MyItem[]; bookings: BookingRow[]; stats: Map<number, ItemStats>; hints: Map<number, Hint>; acting: number | null;
  onAction: (it: MyItem, to: 'active' | 'paused' | 'removed') => void; onPublish: () => void; onEdit: (it: MyItem) => void;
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
      <ul className="mi-grid">
        {items.map(it => {
          const st = ITEM_STATUS[it.status];
          const reqs = bookings.filter(b => b.item_id === it.id);
          const waiting = reqs.filter(b => b.status === 'requested').length;
          const photo = (it.cover && sizedPhoto(it.cover, 480)) ?? itemPhoto({ title: it.title }, 480);
          const busy = acting === -it.id;
          const m = stats.get(it.id), hint = hints.get(it.id), price = it.price_agorot / 100;
          const unit = UNIT_SHORT[it.price_unit] ?? '';
          return (
            <li key={it.id} className={`mi-card${it.status !== 'active' ? ' off' : ''}`}>
              <Link href={`/item/${it.id}`} className="mi-photo" aria-label={`${it.title}, ${st.label}, פתיחת המודעה`}>
                {photo
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={photo} alt="" loading="lazy" />
                  : <Icon name="key" />}
                <span className={`mi-status ${st.tone}`}>{st.label}</span>
              </Link>
              <div className="mi-body">
                <h3 className="mi-title"><Link href={`/item/${it.id}`}>{it.title}</Link></h3>
                <p className="mi-price"><b>₪{num(price)}</b> {unit}{it.city && <span> · {it.city}</span>}</p>
                {waiting > 0 && (
                  <Link href="/account/bookings" className="mi-waiting"><Icon name="inbox" />{waiting === 1 ? 'בקשה אחת מחכה' : `${waiting} בקשות מחכות`} לתשובה שלך<Icon name="chev-l" /></Link>
                )}
                <dl className="mi-nums">
                  <div><dt className="sr-only">צפיות</dt><dd>{it.views === 1 ? 'צפייה אחת' : `${num(it.views)} צפיות`}</dd>{m?.views_week ? <small>{num(m.views_week)} מהן השבוע</small> : null}</div>
                  {!!m?.favorites && <div><dt>שמרו</dt><dd>{num(m.favorites)}</dd></div>}
                  {!!m?.rentals && <div><dt>השכרות</dt><dd>{num(m.rentals)}</dd></div>}
                </dl>
                {m && m.earned_agorot > 0 && <p className="mi-earned"><Icon name="check" />הכניס לך ₪{num(m.earned_agorot / 100)}</p>}
                {hint && <p className="mi-hint">דומים באזור: ₪{num(hint.median)} {unit}. המחיר שלך {priceVerdict(price, hint.median)}.</p>}
                <div className="mi-actions">
                  {it.status !== 'removed' && <button type="button" className="btn-primary sm" disabled={busy} onClick={() => onEdit(it)}><Icon name="sliders" />עריכת פריט</button>}
                  {it.status === 'active' && <button type="button" className="btn-ghost sm" disabled={busy} onClick={() => onAction(it, 'paused')}>השהיה</button>}
                  {it.status === 'paused' && <button type="button" className="btn-ghost sm" disabled={busy} onClick={() => onAction(it, 'active')}>החזרה לאתר</button>}
                  <button type="button" className="link-btn danger" disabled={busy} onClick={() => onAction(it, 'removed')}>הסרה</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
