'use client';
import { useEffect, useRef } from 'react';
import { CAT, UNIT_LABEL } from '@/lib/data';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

const NOTES = [
  { ic: 'check', t: 'אורי אישר את הבקשה שלך', s: 'אוהל משפחתי ל-6 אנשים · 12.12–14.12. נשאר לשלם את מקדמת השירות.', when: 'לפני 20 דקות', ok: true },
  { ic: 'clock', t: 'תזכורת: איסוף מחר ב-10:00', s: 'מקדחה רוטטת וסט מקדחים · פתח תקווה', when: 'לפני 3 שעות' },
  { ic: 'star', t: 'איך היה עם נועם?', s: 'דרגו את ההשכרה של מצלמת Sony A7 III', when: 'אתמול' },
];

// Side drawer for favorites and notifications.
export function SidePanel() {
  const s = useStore();
  const kind = s.dialogs.panel;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (kind && !d.open) d.showModal();
    if (!kind && d.open) d.close();
  }, [kind]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => s.open('panel', null);
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, [s]);

  const favItems = s.items.filter(i => s.favs.has(i.id));
  return (
    <dialog ref={ref} className="panel" aria-labelledby="panelTitle" onClick={e => { if (e.target === e.currentTarget) s.open('panel', null); }}>
      {kind && (
        <>
          <div className="panel-head">
            <h2 id="panelTitle">{kind === 'favs' ? 'פריטים שאהבתי' : 'התראות'}</h2>
            <button type="button" className="icon-btn" aria-label="סגירה" onClick={() => s.open('panel', null)}><Icon name="x" /></button>
          </div>
          <div className="panel-body">
            {kind === 'favs' && (favItems.length ? (
              <ul className="fav-list">
                {favItems.map(it => (
                  <li key={it.id} className="fav-item">
                    <button type="button" className="fav-item-open" onClick={() => { s.open('panel', null); s.open('item', it.id); }}>
                      <span className={`ml-ic ${CAT[it.categoryId].media}`}><Icon name={CAT[it.categoryId].icon} /></span>
                      <span className="ml-txt"><b>{it.title}</b><span>{it.city} · ₪{it.price} {UNIT_LABEL[it.unit]}</span></span>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`הסרת ${it.title} מהפריטים שאהבתי`} onClick={() => s.toggleFav(it.id)}><Icon name="x" /></button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="panel-empty"><Icon name="heart" /><p><b>עוד לא שמרתם פריטים.</b><br />לחצו על הלב בכרטיס של פריט כדי לשמור אותו כאן.</p></div>
            ))}
            {kind === 'notes' && (
              <ul className="note-list">
                {NOTES.map(n => (
                  <li key={n.t} className={`note${n.ok ? ' ok' : ''}`}>
                    <span className="note-ic"><Icon name={n.ic} /></span>
                    <div><b>{n.t}</b><p>{n.s}</p><small>{n.when}</small></div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
