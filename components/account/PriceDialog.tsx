'use client';
// "עריכת מחיר" for one of my items: price, unit, weekly price, deposit and what it costs new, with what similar
// items near it cost (lib/demand.ts priceHint) so the owner can price it right.
import { useEffect, useState } from 'react';
import { updateItemPrice, type MyItem } from '@/lib/bookings-client';
import { priceVerdict } from '@/lib/demand';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { errorText } from '@/lib/errors';

export const UNIT_SHORT: Record<string, string> = { day: 'ליום', weekend: 'לסופ״ש', week: 'לשבוע', event: 'לאירוע' };

/** Change price, weekly price and deposit after publishing. */
export function PriceDialog({ it, hint, onClose, onSaved }: {
  it: MyItem | null; hint: { median: number; count: number } | null; onClose: () => void; onSaved: () => void;
}) {
  const [price, setPrice] = useState(''), [unit, setUnit] = useState('day'), [week, setWeek] = useState(''), [deposit, setDeposit] = useState(''), [newPrice, setNewPrice] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => {
    if (!it) return;
    setPrice(String(it.price_agorot / 100)); setUnit(it.price_unit);
    setWeek(it.week_price_agorot ? String(it.week_price_agorot / 100) : ''); setDeposit(it.deposit_agorot ? String(it.deposit_agorot / 100) : ''); setNewPrice(it.new_price_agorot ? String(it.new_price_agorot / 100) : '');
    setErr('');
  }, [it]);
  const v = +price || 0, w = unit === 'day' ? +week || 0 : 0, dep = +deposit || 0, np = +newPrice || 0;
  const save = async () => {
    if (!(v >= 20)) { setErr('מחיר מינימלי הוא ₪20'); return; }
    if (w && w >= v * 7) { setErr('המחיר השבועי צריך להיות נמוך משבעה ימים במחיר יומי'); return; }
    setBusy(true); setErr('');
    try { await updateItemPrice(it!.id, { price: v, unit, week: w || null, deposit: dep || null, newPrice: np || null }); onSaved(); }
    catch (e) { setErr(errorText(e, 'משהו השתבש')); }
    finally { setBusy(false); }
  };
  const showHint = hint && it && unit === it.price_unit;
  return (
    <Modal open={!!it} onClose={() => { if (!busy) onClose(); }} className="modal modal-sm" labelledBy="priceTitle">
      {it && (
        <div className="modal-body publish-form">
          <h2 id="priceTitle" tabIndex={-1} data-autofocus>עריכת מחיר</h2>
          <p className="hint-sm">{it.title}. הזמנות שכבר נשלחו או אושרו נשארות במחיר שבו הוזמנו.</p>
          {showHint && (
            <p className="ins-price-hint"><Icon name="sparkle" />
              <span>{hint.count} פריטים דומים באזור מתפרסמים בדרך כלל ב-<b>₪{hint.median.toLocaleString('he-IL')} {UNIT_SHORT[unit]}</b>.
                {v >= 20 && <> המחיר שלך {priceVerdict(v, hint.median)}.</>}</span>
            </p>
          )}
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
          <div className="f"><label htmlFor="epNew">כמה עולה פריט כזה חדש? <span className="opt">(לא חובה)</span></label>
            <input id="epNew" type="number" inputMode="numeric" min={0} value={newPrice} onChange={e => setNewPrice(e.target.value)} aria-describedby="epNewHint" />
            <p className="hint-sm" id="epNewHint">מוצג לשוכרים כהערכה שלך, כדי שיראו כמה הם חוסכים.</p></div>
          {v >= 20 && <p className="hint">שוכרים יראו ₪{Math.ceil(v * 1.075 - 1e-9)} {UNIT_SHORT[unit] ?? ''}{w ? ` · ₪${Math.ceil(w * 1.075 - 1e-9)} לשבוע` : ''}.</p>}
          <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
          <button type="button" className="btn-primary wide" disabled={busy} aria-busy={busy} onClick={save}>{busy ? 'שומרים…' : 'שמירה'}</button>
        </div>
      )}
    </Modal>
  );
}
