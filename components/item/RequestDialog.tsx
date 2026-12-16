'use client';
// "שליחת בקשת הזמנה": a short review step (dates, price, an optional note to the
// owner), then a success screen that says exactly what happens next.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isoDay as iso, rangeLong } from '@/lib/booking';
import { requestBooking } from '@/lib/bookings-client';
import type { Item } from '@/lib/data';
import { bookingPrice, ils, split } from '@/lib/money';
import { itemPhoto } from '@/lib/photos';
import { useStore, type DateRange } from '@/lib/store';
import { rangeDays } from '@/components/ui/DatePicker';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { errorText } from '@/lib/errors';
import { TermsCard } from '@/components/handover/TermsCard';
import { IdentityStep } from '@/components/identity/IdentityStep';
import { useIdentity } from '@/components/identity/useIdentity';
import { isIdentityError } from '@/lib/identity';


/** again = a repeat booking from "להזמין שוב": the dates were picked for the renter (same length, first free). */
export function RequestDialog({ it, dates, open, again, rate, onClose }: { it: Item; dates: DateRange; open: boolean; again?: boolean; rate: number; onClose: () => void }) {
  const s = useStore();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sentId, setSentId] = useState<number | null>(null);
  const [terms, setTerms] = useState(false);
  const [recheck, setRecheck] = useState(0);
  const [verified, setVerified] = useState(false);   // just verified in this dialog: say so above the send button
  const idn = useIdentity(open, recheck);   // first rental: verify the identity before the request
  useEffect(() => { if (open) { setErr(''); setSentId(null); setTerms(false); setVerified(false); } }, [open]);

  if (!dates.start) return null;
  const start = dates.start, end = dates.end ?? dates.start;
  const days = rangeDays(dates);
  const f = split(bookingPrice(it, days), rate);   // f.total = what the renter pays in all
  const owner = it.ownerFirstName || 'בעל הפריט';
  const photo = itemPhoto(it, 160);

  const send = async () => {
    setBusy(true); setErr('');
    try {
      const { id } = await requestBooking(it.id, start, end, note.trim());
      setSentId(id); setNote('');
      s.refreshInbox();
    } catch (e) {
      const m = errorText(e);
      if (isIdentityError(m)) setRecheck(n => n + 1); else setErr(m);
    }
    finally { setBusy(false); }
  };

  /** Close the dialog and open the date picker on the page, so the renter can pick other dates. */
  const changeDates = () => {
    onClose();
    setTimeout(() => {
      const t = document.querySelector<HTMLElement>('.book .date-trigger');
      t?.scrollIntoView({ block: 'center' });
      t?.click();
    }, 50);
  };

  return (
    <Modal open={open} onClose={() => { if (!busy) onClose(); }} className="modal modal-sm" labelledBy="reqTitle">
      {sentId === null ? (
        <div className="modal-body publish-form req">
          <h2 id="reqTitle">{again ? `להזמין שוב מ${owner}` : `בקשה ל${owner}`}</h2>
          {again && (
            <p className="hint-sm">בחרנו את התאריכים הפנויים הקרובים, באותו אורך כמו בפעם הקודמת.{' '}
              <button type="button" className="link-btn" onClick={changeDates}>בחירת תאריכים אחרים</button></p>
          )}
          <div className="req-item">
            {photo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={photo} alt="" />
              : <span className="req-ph"><Icon name="key" /></span>}
            <div><b>{it.title}</b><span>{it.city}</span></div>
          </div>
          <dl className="req-facts">
            <div><dt><Icon name="cal" />תאריכים</dt><dd>{rangeLong(iso(start), iso(end))}</dd></div>
            <div><dt>מחיר ההשכרה</dt><dd>{ils(f.total)}</dd></div>
            <div className="sub"><dt>דמי שריון באתר, רק אחרי שהבקשה מאושרת</dt><dd>{ils(f.deposit)}</dd></div>
            <div className="sub"><dt>ל{owner} באיסוף</dt><dd>{ils(f.rest)}</dd></div>
          </dl>
          <div className="f">
            <label htmlFor="reqNote">הודעה ל{owner} <span className="opt">(לא חובה)</span></label>
            <textarea id="reqNote" rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)}
              placeholder="למשל: לטיול משפחתי בגליל, נוח לי לאסוף ביום חמישי בערב" aria-describedby="reqNoteHint" />
            <p className="hint-sm" id="reqNoteHint">מספרי טלפון ומיילים מוסתרים עד התשלום, כדי לשמור על שניכם.</p>
          </div>
          {idn?.required ? <IdentityStep id={idn} next={`/item/${it.id}`} onVerified={() => { setVerified(true); setRecheck(n => n + 1); }} /> : <>
            {verified && <p className="id-ok" role="status"><Icon name="check" />הזהות אומתה. אפשר לשלוח את הבקשה.</p>}
            <TermsCard accepted={terms} onAccept={setTerms} compact />
            <p className="req-promise"><Icon name="shield" />לא תחויבו עכשיו. {owner} יקבל/תקבל מייל, ויש לו/ה 24 שעות לאשר שהפריט פנוי.</p>
            <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
            <button type="button" className="btn-primary wide" onClick={send} disabled={busy || !terms} aria-busy={busy}>{busy ? 'שולחים…' : 'שליחת הבקשה'}</button>
            {!terms && !busy && <p className="hint-sm center">כדי לשלוח, צריך לסמן למעלה את התיבה &quot;קראתי והסכמתי&quot;.</p>}
          </>}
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
