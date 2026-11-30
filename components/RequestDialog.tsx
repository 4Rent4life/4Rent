'use client';
// "שליחת בקשת הזמנה": a short review step (dates, price, an optional note to the
// owner), then a success screen that says exactly what happens next.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { rangeLong } from '@/lib/booking';
import { requestBooking } from '@/lib/bookings-client';
import type { Item } from '@/lib/data';
import { ils, priceUnits, split } from '@/lib/money';
import { itemPhoto } from '@/lib/photos';
import { useStore, type DateRange } from '@/lib/store';
import { rangeDays } from './DatePicker';
import { Icon } from './Icon';
import { Modal } from './Modal';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function RequestDialog({ it, dates, open, onClose }: { it: Item; dates: DateRange; open: boolean; onClose: () => void }) {
  const s = useStore();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sentId, setSentId] = useState<number | null>(null);
  useEffect(() => { if (open) { setErr(''); setSentId(null); } }, [open]);

  if (!dates.start) return null;
  const start = dates.start, end = dates.end ?? dates.start;
  const days = rangeDays(dates);
  const f = split(it.ownerPrice * priceUnits(it.unit, days));   // f.total = what the renter pays in all
  const listed = it.price * priceUnits(it.unit, days);           // card price × units (rounded up per unit)
  const saved = Math.round((listed - f.total) * 100) / 100;
  const owner = it.ownerFirstName || 'בעל הפריט';
  const photo = itemPhoto(it, 160);

  const send = async () => {
    setBusy(true); setErr('');
    try {
      const { id } = await requestBooking(it.id, start, end, note.trim());
      setSentId(id); setNote('');
      s.refreshInbox();
    } catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש. נסו שוב.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={() => { if (!busy) onClose(); }} className="modal modal-sm" labelledBy="reqTitle">
      {sentId === null ? (
        <div className="modal-body publish-form req">
          <h2 id="reqTitle">בקשה ל{owner}</h2>
          <div className="req-item">
            {photo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={photo} alt="" />
              : <span className="req-ph"><Icon name="key" /></span>}
            <div><b>{it.title}</b><span>{it.city}</span></div>
          </div>
          <dl className="req-facts">
            <div><dt><Icon name="cal" />תאריכים</dt><dd>{rangeLong(iso(start), iso(end))}</dd></div>
            {saved > 0 && <div><dt>לפי המחיר באתר</dt><dd>{ils(listed)}</dd></div>}
            {saved > 0 && <div className="sub"><dt>עיגול לטובתך</dt><dd>−{ils(saved)}</dd></div>}
            <div><dt>{saved > 0 ? 'סך הכול לתשלום' : 'מחיר ההשכרה'}</dt><dd>{ils(f.total)}</dd></div>
            <div className="sub"><dt>דמי תפעול באתר, רק אחרי שהבקשה מאושרת</dt><dd>{ils(f.deposit)}</dd></div>
            <div className="sub"><dt>ל{owner} באיסוף</dt><dd>{ils(f.rest)}</dd></div>
          </dl>
          <div className="f">
            <label htmlFor="reqNote">הודעה ל{owner} <span className="opt">(לא חובה)</span></label>
            <textarea id="reqNote" rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)}
              placeholder="למשל: לטיול משפחתי בגליל, נוח לי לאסוף ביום חמישי בערב" aria-describedby="reqNoteHint" />
            <p className="hint-sm" id="reqNoteHint">מספרי טלפון ומיילים מוסתרים עד התשלום, כדי לשמור על שניכם.</p>
          </div>
          <p className="req-promise"><Icon name="shield" />לא תחויבו עכשיו. {owner} יקבל/תקבל מייל, ויש לו/ה 24 שעות לאשר שהפריט פנוי.</p>
          <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
          <button type="button" className="btn-primary wide" onClick={send} disabled={busy} aria-busy={busy}>{busy ? 'שולחים…' : 'שליחת הבקשה'}</button>
        </div>
      ) : (
        <div className="modal-body req-done" aria-live="polite">
          <span className="req-done-ic" aria-hidden="true"><Icon name="check" /></span>
          <h2 id="reqTitle">הבקשה נשלחה ל{owner}</h2>
          <ol className="req-next">
            <li className="now"><b>{owner} מקבל/ת מייל עכשיו</b><span>ויש לו/ה 24 שעות לאשר שהפריט פנוי.</span></li>
            <li><b>נעדכן אותך במייל ובפעמון</b><span>ברגע שתהיה תשובה.</span></li>
            <li><b>אחרי האישור נפתח צ&apos;אט ביניכם</b><span>לתיאום האיסוף.</span></li>
          </ol>
          <div className="req-done-actions">
            <Link href={`/bookings/${sentId}`} className="btn-primary" onClick={onClose}>לצפייה בבקשה</Link>
            <button type="button" className="btn-ghost" onClick={onClose}>המשך גלישה</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
