'use client';
import { useEffect, useState } from 'react';
import { CAT, UNIT_LABEL } from '@/lib/data';
import { isFree, supabase } from '@/lib/items';
import { ils, priceUnits, split } from '@/lib/money';
import { demoPhoto, isDemoListing } from '@/lib/photos';
import { useStore, type DateRange } from '@/lib/store';
import { DatePicker, rangeDays } from './DatePicker';
import { Icon } from './Icon';
import { Modal } from './Modal';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function ItemDialog() {
  const s = useStore();
  const it = s.items.find(x => x.id === s.dialogs.item) ?? null;
  const [dates, setDates] = useState<DateRange>({ start: null, end: null });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // fresh state each time an item opens; count the view
  useEffect(() => {
    if (!it) return;
    setDates(s.dates); setErr('');
    if (s.source === 'supabase') supabase()?.rpc('increment_item_views', { p_item_id: it.id }).then(() => {}, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it?.id]);

  // is the item taken on the chosen dates?
  useEffect(() => {
    if (!it || !dates.start) { setBusy(false); return; }
    const end = dates.end ?? dates.start;
    if (s.source !== 'supabase') { setBusy(!isFree(it, dates.start, end)); return; }
    let cancelled = false;
    supabase()!.rpc('item_busy_ranges', { p_item_id: it.id }).then(({ data }) => {
      if (cancelled || !data) return;
      const from = iso(dates.start!), to = iso(new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1));
      // ranges come back as "[YYYY-MM-DD,YYYY-MM-DD)"
      setBusy((data as { during: string }[]).some(r => {
        const [a, b] = r.during.slice(1, -1).split(',');
        return a < to && from < b;
      }));
    });
    return () => { cancelled = true; };
  }, [it, dates, s.source]);

  const close = () => s.open('item', null);
  if (!it) return <Modal open={false} onClose={close}><div /></Modal>;

  const c = CAT[it.categoryId];
  const photo = demoPhoto(it.title, 700);
  const days = rangeDays(dates);
  const price = it.price * priceUnits(it.unit, days);
  const f = split(price);
  const basis = it.unit === 'day' && days > 1 ? `₪${it.price} × ${days} ימים` : `מחיר ההשכרה (${UNIT_LABEL[it.unit]})`;
  const shownErr = err || (busy ? 'הפריט תפוס בחלק מהתאריכים האלה. בחרו תאריכים אחרים.' : '');

  const send = () => {
    if (!dates.start) { setErr('בחרו תאריכי השכרה כדי לשלוח בקשה'); return; }
    if (busy) return;
    s.requireLogin(() => {
      close();
      s.toast(`הבקשה נשלחה ל${it.ownerFirstName}. נעדכן אתכם ב-SMS כשתאושר`);
    }, 'כדי לשלוח בקשת הזמנה צריך להתחבר קודם.');
  };

  return (
    <Modal open onClose={close} labelledBy="mTitle">
      <div className="modal-body">
        <div className={`m-media ${c.media}${photo ? ' has-photo' : ''}`}>
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} srcSet={`${photo} 1x, ${demoPhoto(it.title, 1400)} 2x`} alt={it.title} />
            : <Icon name={c.icon} />}
        </div>
        <div className="m-inner">
          <h2 id="mTitle">{it.title}</h2>
          {isDemoListing(it.title) && <p className="demo-note"><Icon name="help" />פריט לדוגמה בלבד, להמחשת האתר. התמונה להמחשה.</p>}
          <div className="owner-line">
            <span className="avatar" aria-hidden="true">{it.ownerFirstName.slice(0, 1)}</span>
            {it.ownerFirstName} · {it.city}
            {it.rating !== null && <> · <Icon name="star" /> {it.rating.toFixed(1)} ({it.reviews} דירוגים)</>}
          </div>
          <div className="f">
            <span className="field-label" id="mDatesLbl">תאריכי השכרה</span>
            <DatePicker labelId="mDatesLbl" boxed describedBy="mDatesErr" value={dates} onChange={d => { setDates(d); setErr(''); }} />
            <p className="err" id="mDatesErr" role="alert">{shownErr}</p>
          </div>
          <div className="breakdown">
            <div><span>{basis}</span><span>{ils(price)}</span></div>
            <div className="now"><span>משלמים עכשיו באתר, רק אחרי אישור</span><span>{ils(f.deposit)}</span></div>
            <div><span>משלמים ל{it.ownerFirstName} באיסוף</span><span>{ils(f.rest)}</span></div>
          </div>
          <p className="m-note"><Icon name="shield" />לא תחויבו עד שבעל הפריט יאשר שהוא פנוי. אם אין תשובה תוך 24 שעות, הבקשה פגה. שם, טלפון וכתובת איסוף נחשפים אחרי התשלום.</p>
          <button className="btn-primary wide" type="button" onClick={send}>שליחת בקשת הזמנה</button>
        </div>
      </div>
    </Modal>
  );
}
