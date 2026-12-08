'use client';
// "עריכת פריט" for one of my items: name, description, price, unit, weekly price, deposit
// (with what similar items near it cost, lib/demand.ts priceHint), its photos (EditPhotos) and the
// dates I'm not available (BlockedDates). Saving is in lib/item-edit.ts.
import { useEffect, useState } from 'react';
import type { MyItem } from '@/lib/bookings-client';
import { priceVerdict } from '@/lib/demand';
import { updateItem } from '@/lib/item-edit';
import { listPrice } from '@/lib/money';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { errorText } from '@/lib/errors';
import { BlockedDates } from './BlockedDates';
import { EditPhotos } from './EditPhotos';

export const UNIT_SHORT: Record<string, string> = { day: 'ליום', week: 'לשבוע' };

export function EditItemDialog({ it, hint, onClose, onSaved, onPhotosSaved }: {
  it: MyItem | null; hint: { median: number; count: number } | null; onClose: () => void; onSaved: () => void; onPhotosSaved: () => void;
}) {
  const [title, setTitle] = useState(''), [desc, setDesc] = useState('');
  const [price, setPrice] = useState(''), [unit, setUnit] = useState('day'), [week, setWeek] = useState(''), [deposit, setDeposit] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => {
    if (!it) return;
    setTitle(it.title); setDesc(it.description);
    setPrice(String(it.price_agorot / 100)); setUnit(it.price_unit);
    setWeek(it.week_price_agorot ? String(it.week_price_agorot / 100) : ''); setDeposit(it.deposit_agorot ? String(it.deposit_agorot / 100) : '');
    setErr('');
  }, [it]);
  const v = +price || 0, w = unit === 'day' ? +week || 0 : 0, dep = +deposit || 0;
  const save = async () => {
    if (title.trim().length < 3) { setErr('כתבו שם לפריט, לפחות 3 תווים'); return; }
    if (!(v >= 20)) { setErr('מחיר מינימלי הוא ₪20'); return; }
    if (w && w >= v * 7) { setErr('המחיר השבועי צריך להיות נמוך משבעה ימים במחיר יומי'); return; }
    setBusy(true); setErr('');
    try { await updateItem(it!.id, { title, description: desc, price: v, unit, week: w || null, deposit: dep || null }); onSaved(); }
    catch (e) { setErr(errorText(e, 'משהו השתבש')); }
    finally { setBusy(false); }
  };
  const showHint = hint && it && unit === it.price_unit;
  return (
    <Modal open={!!it} onClose={() => { if (!busy) onClose(); }} className="modal" labelledBy="editTitle">
      {it && (
        <div className="modal-body publish-form">
          <h2 id="editTitle" tabIndex={-1} data-autofocus>עריכת פריט</h2>
          <EditPhotos itemId={it.id} onSaved={onPhotosSaved} />
          <div className="f"><label htmlFor="eiName">שם הפריט</label>
            <input id="eiName" maxLength={80} value={title} onChange={e => setTitle(e.target.value)} /></div>
          <div className="f"><label htmlFor="eiDesc">תיאור <span className="opt">(לא חובה)</span></label>
            <textarea id="eiDesc" rows={3} maxLength={2000} value={desc} onChange={e => setDesc(e.target.value)} aria-describedby="eiDescHint" />
            <p className="hint-sm" id="eiDescHint">פרטי קשר נחשפים לשוכר אחרי שריון הפריט, ולכן אין צורך לכתוב אותם כאן.</p></div>
          {showHint && (
            <p className="ins-price-hint"><Icon name="sparkle" />
              <span>{hint.count} פריטים דומים באזור מתפרסמים בדרך כלל ב-<b>₪{hint.median.toLocaleString('he-IL')} {UNIT_SHORT[unit]}</b>.
                {v >= 20 && <> המחיר שלך {priceVerdict(v, hint.median)}.</>}</span>
            </p>
          )}
          <div className="f2">
            <div className="f"><label htmlFor="eiPrice">מחיר</label>
              <input id="eiPrice" type="number" inputMode="numeric" min={20} value={price} onChange={e => setPrice(e.target.value)} /></div>
            <div className="f"><label htmlFor="eiUnit">לכל</label>
              <select id="eiUnit" value={unit} onChange={e => setUnit(e.target.value)}>{Object.entries(UNIT_SHORT).map(([k, l]) => <option key={k} value={k}>{l.replace(/^ל/, '')}</option>)}</select></div>
          </div>
          {unit === 'day' && <div className="f"><label htmlFor="eiWeek">מחיר לשבוע שלם <span className="opt">(אופציונלי)</span></label>
            <input id="eiWeek" type="number" inputMode="numeric" min={20} value={week} onChange={e => setWeek(e.target.value)} /></div>}
          <div className="f"><label htmlFor="eiDep">פיקדון <span className="opt">(אופציונלי)</span></label>
            <input id="eiDep" type="number" inputMode="numeric" min={0} value={deposit} onChange={e => setDeposit(e.target.value)} /></div>
          {v >= 20 && <p className="hint">שוכרים יראו ₪{listPrice(v)} {UNIT_SHORT[unit] ?? ''}{w ? ` · ₪${listPrice(w)} לשבוע` : ''}. הזמנות שכבר נשלחו נשארות במחיר שבו הוזמנו.</p>}
          <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
          <button type="button" className="btn-primary wide" disabled={busy} aria-busy={busy} onClick={save}>{busy ? 'שומרים…' : 'שמירת השינויים'}</button>
          <BlockedDates itemId={it.id} />
        </div>
      )}
    </Modal>
  );
}
