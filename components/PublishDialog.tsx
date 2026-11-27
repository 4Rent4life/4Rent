'use client';
import { useState } from 'react';
import { CATS, REGIONS } from '@/lib/data';
import { FEE, ils } from '@/lib/money';
import { useStore } from '@/lib/store';
import { Modal } from './Modal';

export function PublishDialog() {
  const s = useStore();
  const [name, setName] = useState(''), [price, setPrice] = useState('');
  const [errs, setErrs] = useState<{ name?: string; price?: string }>({});
  const close = () => s.open('publish', false);
  const v = +price || 0;
  return (
    <Modal open={s.dialogs.publish} onClose={close} labelledBy="pTitle">
      <form className="modal-body publish-form" noValidate onSubmit={e => {
        e.preventDefault();
        const next = {
          name: name.trim().length < 3 ? 'כתבו שם לפריט, לפחות 3 תווים' : undefined,
          price: !(v >= 20) ? 'מחיר מינימלי הוא ₪20' : undefined,
        };
        setErrs(next);
        if (next.name) return document.getElementById('pName')?.focus();
        if (next.price) return document.getElementById('pPrice')?.focus();
        close(); setName(''); setPrice('');
        s.toast('הפריט נשלח לאישור. נודיע לכם כשיתפרסם');
      }}>
        <h2 id="pTitle">פרסום פריט להשכרה</h2>
        <div className="f"><label htmlFor="pName">שם הפריט <span aria-hidden="true">*</span></label>
          <input id="pName" required placeholder="לדוגמה: אוהל ל-4 אנשים" value={name} onChange={e => setName(e.target.value)} aria-invalid={!!errs.name || undefined} />
          <p className="err" role="alert">{errs.name}</p></div>
        <div className="f2">
          <div className="f"><label htmlFor="pCat">קטגוריה</label>
            <select id="pCat">{CATS.filter(c => c.id !== 'all').map(c => <option key={c.id}>{c.label}</option>)}</select></div>
          <div className="f"><label htmlFor="pCity">עיר</label>
            <select id="pCity">{REGIONS.map(r => <optgroup key={r.id} label={r.label}>{r.cities.map(c => <option key={c}>{c}</option>)}</optgroup>)}</select></div>
        </div>
        <div className="f2">
          <div className="f"><label htmlFor="pPrice">מחיר <span aria-hidden="true">*</span></label>
            <input id="pPrice" type="number" inputMode="numeric" min={20} required placeholder="₪" value={price} onChange={e => setPrice(e.target.value)} aria-invalid={!!errs.price || undefined} />
            <p className="err" role="alert">{errs.price}</p></div>
          <div className="f"><label htmlFor="pUnit">לכל</label>
            <select id="pUnit"><option>יום</option><option>סופ״ש</option><option>שבוע</option><option>אירוע</option></select></div>
        </div>
        <p className="hint">אחרי עמלה של 7.5% תקבלו {ils(v - Math.round(v * FEE * 100) / 100)} באיסוף.</p>
        <button className="btn-primary wide" type="submit">פרסום הפריט</button>
      </form>
    </Modal>
  );
}
