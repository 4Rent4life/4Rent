'use client';
// The "פרסום פריט להשכרה" dialog: the form, its checks, and the "הפריט באוויר" screen after.
// Rules: signed in (the opener checks that), at least one photo; more photos and videos
// optional. The listing goes live at once (no staff approval); the staff get an email and the
// item shows in "חדש להשכרה". Saving is in publishItem.ts, the photos part in MediaPicker.tsx.
import { useEffect, useRef, useState } from 'react';
import { CATS, UNIT_LABEL, type Item, type PriceUnit } from '@/lib/data';
import { errorText } from '@/lib/errors';
import { FEE, ils, listPrice } from '@/lib/money';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AddressFields } from './AddressFields';
import type { City } from './CityBox';
import { MediaPicker, type Media } from './MediaPicker';
import { PriceEstimate } from './PriceEstimate';
import { Published } from './Published';
import { PublishTips } from './PublishTips';
import { publishItem } from './publishItem';

const UNITS: PriceUnit[] = ['day', 'week'];

export function PublishDialog() {
  const s = useStore();
  const [name, setName] = useState(''), [price, setPrice] = useState('');
  const [cat, setCat] = useState(CATS.find(c => c.id !== 'all')!.id);
  const [city, setCity] = useState<City | null>(null);
  const [unit, setUnit] = useState<PriceUnit>('day');
  const [desc, setDesc] = useState(''), [street, setStreet] = useState(''), [num, setNum] = useState('');
  const [week, setWeek] = useState(''), [deposit, setDeposit] = useState('');
  const [done, setDone] = useState<(Item & { held: boolean }) | null>(null);    // published: the "what now" screen
  const [media, setMedia] = useState<Media[]>([]);
  const [errs, setErrs] = useState<{ name?: string; price?: string; media?: string; street?: string; city?: string; week?: string; deposit?: string }>({});
  const [busy, setBusy] = useState(''), [failed, setFailed] = useState('');
  const open = s.dialogs.publish && !!s.user;

  // free preview URLs when the dialog unmounts
  const mediaRef = useRef(media);
  mediaRef.current = media;
  useEffect(() => () => mediaRef.current.forEach(m => URL.revokeObjectURL(m.url)), []);

  const reset = () => {
    media.forEach(m => URL.revokeObjectURL(m.url));
    setName(''); setPrice(''); setDesc(''); setStreet(''); setNum(''); setMedia([]); setErrs({}); setFailed(''); setUnit('day'); setCity(null); setWeek(''); setDeposit(''); setDone(null);
  };
  // a half-filled form is not thrown away by a stray tap: Esc and the backdrop stay off, and X asks first
  const dirty = !done && !!(name.trim() || desc.trim() || price || week || deposit || street.trim() || num.trim() || media.length || city);
  const [ask, setAsk] = useState(false);
  const discard = () => { s.open('publish', false); reset(); };
  const close = () => { if (busy) return; if (dirty) { setAsk(true); return; } discard(); };
  const v = +price || 0;
  const w = unit === 'day' ? +week || 0 : 0;
  const dep = +deposit || 0;
  const hasPhoto = media.some(m => m.kind === 'image');

  return (
    <>
    <Modal open={open} onClose={close} labelledBy="pTitle" locked={dirty}>
      <form className="modal-body publish-form" noValidate aria-busy={!!busy} onSubmit={async e => {
        e.preventDefault();
        if (busy) return;
        const next = {
          media: !hasPhoto ? 'צריך להוסיף לפחות תמונה אחת של הפריט' : undefined,
          name: name.trim().length < 3 ? 'כתבו שם לפריט, לפחות 3 תווים' : undefined,
          price: !(v >= 20) ? 'מחיר מינימלי הוא ₪20' : v > 100000 ? 'המחיר גבוה מדי' : undefined,
          city: !city ? 'בחרו יישוב מהרשימה: מתחילים להקליד ולוחצים על השם' : undefined,
          street: city && street.trim().length < 2 ? 'כתבו את הרחוב (ואם יש, את מספר הבית)' : undefined,
          week: w && (w < 20 || w > 100000) ? 'מחיר שבועי בין ₪20 ל-₪100,000' : w && v && w >= v * 7 ? 'המחיר השבועי צריך להיות נמוך משבעה ימים במחיר יומי' : undefined,
          deposit: dep && dep > 100000 ? 'הפיקדון גבוה מדי' : undefined,
        };
        setErrs(next); setFailed('');
        if (next.media) return document.getElementById('pMediaBtn')?.focus();
        if (next.name) return document.getElementById('pName')?.focus();
        if (next.price) return document.getElementById('pPrice')?.focus();
        if (next.week) return document.getElementById('pWeek')?.focus();
        if (next.deposit) return document.getElementById('pDeposit')?.focus();
        if (next.city) return document.getElementById('pCity')?.focus();
        if (next.street) return document.getElementById('pStreet')?.focus();
        try {
          const item = await publishItem({ name, desc, cat, unit, city: city!, address: `${street.trim()} ${num.trim()}`.trim(), media, price: v, week: w, deposit: dep}, s.user!, setBusy);
          s.addItem(item);
          setBusy(''); setDone(item);
        } catch (e2) {
          setBusy('');
          setFailed(errorText(e2));
        }
      }}>
        {done ? <Published it={done} held={done.held} onClose={() => { s.open('publish', false); reset(); }} onOpen={() => { s.open('publish', false); reset(); s.openItem(done.id); }} /> : <>
        <h2 id="pTitle">פרסום פריט להשכרה</h2>

        <MediaPicker media={media} setMedia={setMedia} error={errs.media} setError={msg => setErrs(e => ({ ...e, media: msg }))} disabled={!!busy} />

        <div className="f"><label htmlFor="pName">שם הפריט <span aria-hidden="true">*</span></label>
          <input id="pName" required maxLength={80} placeholder="לדוגמה: אוהל ל-4 אנשים" value={name} onChange={e => setName(e.target.value)} aria-invalid={!!errs.name || undefined} />
          <p className="err" role="alert">{errs.name}</p></div>
        <div className="f"><label htmlFor="pCat">קטגוריה</label>
          <select id="pCat" value={cat} onChange={e => setCat(e.target.value)}>{CATS.filter(c => c.id !== 'all').map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
        <div className="f"><label htmlFor="pDesc">תיאור <span className="opt">(לא חובה)</span></label>
          <textarea id="pDesc" rows={2} maxLength={2000} placeholder="מצב הפריט, מה כלול, דגשים לשימוש" value={desc} onChange={e => setDesc(e.target.value)} aria-describedby="pDescHint" />
          <p className="hint-sm" id="pDescHint">פרטי קשר נחשפים לשוכר אחרי שריון הפריט, ולכן אין צורך לכתוב אותם כאן.</p></div>
        <div className="f2">
          <div className="f"><label htmlFor="pPrice">מחיר <span aria-hidden="true">*</span></label>
            <input id="pPrice" type="number" inputMode="numeric" min={20} required placeholder="₪" value={price} onChange={e => setPrice(e.target.value)} aria-invalid={!!errs.price || undefined} />
            <p className="err" role="alert">{errs.price}</p></div>
          <div className="f"><label htmlFor="pUnit">לכל</label>
            <select id="pUnit" value={unit} onChange={e => setUnit(e.target.value as PriceUnit)}>{UNITS.map(un => <option key={un} value={un}>{UNIT_LABEL[un].replace(/^ל/, '')}</option>)}</select></div>
        </div>
        {unit === 'day' && (
          <div className="f"><label htmlFor="pWeek">מחיר לשבוע שלם <span className="opt">(אופציונלי)</span></label>
            <input id="pWeek" type="number" inputMode="numeric" min={20} placeholder={v ? `למשל ₪${Math.round(v * 5)}` : '₪'} value={week} onChange={e => setWeek(e.target.value)} aria-describedby="pWeekHint" aria-invalid={!!errs.week || undefined} />
            <p className="hint-sm" id="pWeekHint">מי ששוכר שבוע או יותר משלם את המחיר הזה לכל שבוע. הנחה לשבוע מושכת השכרות ארוכות.</p>
            <p className="err" role="alert">{errs.week}</p></div>
        )}
        <p className="hint" aria-live="polite">
          {v >= 20
            ? <>באתר יוצג {ils(listPrice(v))} {UNIT_LABEL[unit]}, כולל דמי השריון של השוכר. באיסוף תקבלו {ils(v - Math.round(v * FEE * 100) / 100)}, אחרי דמי שריון של 7.5%.</>
            : <>השוכרים יראו את המחיר שתקבעו יחד עם דמי השריון שלהם (7.5%).</>}
        </p>
        <PriceEstimate title={name} cat={cat} unit={unit} at={city} price={v} />
        <div className="f"><label htmlFor="pDeposit">פיקדון <span className="opt">(אופציונלי)</span></label>
          <input id="pDeposit" type="number" inputMode="numeric" min={0} placeholder="₪" value={deposit} onChange={e => setDeposit(e.target.value)} aria-describedby="pDepositHint" aria-invalid={!!errs.deposit || undefined} />
          <p className="hint-sm" id="pDepositHint">השוכר משלם לך אותו באיסוף, והוא חוזר אליו כשהפריט מוחזר במצב טוב. 4Rent לא מחזיקה את הכסף.</p>
          <p className="err" role="alert">{errs.deposit}</p></div>
        <AddressFields city={city} setCity={c => { setCity(c); if (c) setErrs(x => ({ ...x, city: undefined })); }}
          street={street} setStreet={setStreet} num={num} setNum={setNum} errs={errs} />
        <PublishTips />
        <div role="alert">{failed && <p className="form-alert"><Icon name="x" />{failed}</p>}</div>
        <button className="btn-primary wide" type="submit" disabled={!!busy} aria-busy={!!busy}>{busy || 'פרסום הפריט'}</button>
        <p className="hint-sm center">הפריט מתפרסם מיד ומופיע ב״חדש להשכרה״.</p>
        </>}
      </form>
    </Modal>
    <ConfirmDialog onClose={() => setAsk(false)}
      c={ask && open ? { title: 'לצאת בלי לפרסם?', text: 'מה שמילאתם בטופס יימחק.', ok: 'יציאה בלי לשמור', cancel: 'חזרה לטופס', danger: true, run: discard } : null} />
    </>
  );
}
