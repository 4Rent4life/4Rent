'use client';
// "הפריטים שלי": my listings with their status, pause / restore and "עריכת מחיר".
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { whenShort, type BookingRow } from '@/lib/booking';
import { updateItemPrice, type MyItem } from '@/lib/bookings-client';
import { itemPhoto } from '@/lib/photos';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { errorText } from '@/lib/errors';

const ITEM_STATUS: Record<MyItem['status'], { label: string; tone: 'ok' | 'wait' | 'bad' }> = {
  active: { label: 'מפורסם', tone: 'ok' }, paused: { label: 'מושהה', tone: 'wait' }, draft: { label: 'טיוטה', tone: 'wait' },
  pending_review: { label: 'בבדיקה', tone: 'wait' }, rejected: { label: 'נדחה', tone: 'bad' }, removed: { label: 'הוסר', tone: 'bad' },
};

const UNIT_SHORT: Record<string, string> = { day: 'ליום', weekend: 'לסופ״ש', week: 'לשבוע', event: 'לאירוע' };

/** Change price, weekly price and deposit after publishing. */
export function PriceDialog({ it, onClose, onSaved }: { it: MyItem | null; onClose: () => void; onSaved: () => void }) {
  const [price, setPrice] = useState(''), [unit, setUnit] = useState('day'), [week, setWeek] = useState(''), [deposit, setDeposit] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => {
    if (!it) return;
    setPrice(String(it.price_agorot / 100)); setUnit(it.price_unit);
    setWeek(it.week_price_agorot ? String(it.week_price_agorot / 100) : ''); setDeposit(it.deposit_agorot ? String(it.deposit_agorot / 100) : '');
    setErr('');
  }, [it]);
  const v = +price || 0, w = unit === 'day' ? +week || 0 : 0, dep = +deposit || 0;
  const save = async () => {
    if (!(v >= 20)) { setErr('מחיר מינימלי הוא ₪20'); return; }
    if (w && w >= v * 7) { setErr('המחיר השבועי צריך להיות נמוך משבעה ימים במחיר יומי'); return; }
    setBusy(true); setErr('');
    try { await updateItemPrice(it!.id, { price: v, unit, week: w || null, deposit: dep || null }); onSaved(); }
    catch (e) { setErr(errorText(e, 'משהו השתבש')); }
    finally { setBusy(false); }
  };
  return (
    <Modal open={!!it} onClose={() => { if (!busy) onClose(); }} className="modal modal-sm" labelledBy="priceTitle">
      {it && (
        <div className="modal-body publish-form">
          <h2 id="priceTitle" tabIndex={-1} data-autofocus>עריכת מחיר</h2>
          <p className="hint-sm">{it.title}. הזמנות שכבר נשלחו או אושרו נשארות במחיר שבו הוזמנו.</p>
          <div className="f2">
            <div className="f"><label htmlFor="epPrice">מחיר</label>
              <input id="epPrice" type="number" inputMode="numeric" min={20} value={price} onChange={e => setPrice(e.target.value)} /></div>
            <div className="f"><label htmlFor="epUnit">לכל</label>
              <select id="epUnit" value={unit} onChange={e => setUnit(e.target.value)}>{Object.entries(UNIT_SHORT).map(([k, l]) => <option key={k} value={k}>{String(l).replace(/^ל/, '')}</option>)}</select></div>
          </div>
          {unit === 'day' && <div className="f"><label htmlFor="epWeek">מחיר לשבוע שלם <span className="opt">(אופציונלי)</span></label>
            <input id="epWeek" type="number" inputMode="numeric" min={20} value={week} onChange={e => setWeek(e.target.value)} /></div>}
          <div className="f"><label htmlFor="epDep">פיקדון <span className="opt">(אופציונלי)</span></label>
            <input id="epDep" type="number" inputMode="numeric" min={0} value={deposit} onChange={e => setDeposit(e.target.value)} /></div>
          {v >= 20 && <p className="hint">שוכרים יראו ₪{Math.ceil(v * 1.075 - 1e-9)} {UNIT_SHORT[unit] ?? ''}{w ? ` · ₪${Math.ceil(w * 1.075 - 1e-9)} לשבוע` : ''}.</p>}
          <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
          <button type="button" className="btn-primary wide" disabled={busy} aria-busy={busy} onClick={save}>{busy ? 'שומרים…' : 'שמירה'}</button>
        </div>
      )}
    </Modal>
  );
}

export function ItemsList({ items, bookings, acting, onAction, onPublish, onPrice }: {
  items: MyItem[]; bookings: BookingRow[]; acting: number | null;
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
        <h2 className="bk-sub">{items.length} פריטים</h2>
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
          return (
            <li key={it.id} className={`bk-row${it.status !== 'active' ? ' dim' : ''}`}>
              <Link href={`/item/${it.id}`} className="bk-main" aria-label={`${it.title}, ${st.label}, ₪${it.price_agorot / 100} ${UNIT_SHORT[it.price_unit] ?? ''}`}>
                <span className="bk-thumb">
                  {photo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={photo} alt="" loading="lazy" />
                    : <Icon name="key" />}
                </span>
                <span className="bk-txt">
                  <span className="bk-top"><b>{it.title}</b><small>{whenShort(it.created_at)}</small></span>
                  <span className="bk-item">₪{(it.price_agorot / 100).toLocaleString('he-IL')} {UNIT_SHORT[it.price_unit] ?? ''}{it.city ? ` · ${it.city}` : ''}</span>
                  <span className="bk-meta">
                    <span className={`bk-pill ${st.tone}`}>{st.label}</span>
                    <span className="mi-stat"><Icon name="eye" />{it.views.toLocaleString('he-IL')} צפיות</span>
                    {waiting > 0 && <span className="mi-stat hot"><Icon name="inbox" />{waiting} מחכות לתשובה</span>}
                    {live > 0 && <span className="mi-stat"><Icon name="check" />{live} מאושרות</span>}
                  </span>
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
