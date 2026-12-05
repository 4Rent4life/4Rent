'use client';
// "מסננים נוספים": price range, distance, rating, verified / fast owners and sort.
// Changes apply live; the footer button shows how many items match.
import { useEffect, useRef, useState } from 'react';
import { moreCount, NO_MORE, useStore, type MoreFilters as MF, type SortBy } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { itemsText } from '@/lib/hebrew';

const SORTS: [SortBy, string][] = [['best', 'מומלצים'], ['price-asc', 'מחיר: מהנמוך'], ['price-desc', 'מחיר: מהגבוה'], ['near', 'הכי קרוב'], ['rating', 'דירוג']];
const KMS = [5, 10, 25, 50];
const PRICES: [string, number | null, number | null][] = [['עד ₪50', null, 50], ['₪50–150', 50, 150], ['₪150–300', 150, 300], ['₪300+', 300, null]];

export function MoreFilters({ variant }: { variant: 'search' | 'bar' }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const m = s.more;
  const n = moreCount(m);
  const set = (p: Partial<MF>) => s.setMore({ ...m, ...p });

  useEffect(() => {
    if (!open) return;
    setSheet(matchMedia('(max-width: 760px)').matches);
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(+v) || 0));
  const chip = (on: boolean, label: string, onClick: () => void, disabled = false) => (
    <button key={label} type="button" className={`fchip${on ? ' is-on' : ''}`} aria-pressed={on} disabled={disabled} onClick={onClick}>{label}</button>
  );

  return (
    <div className={`more more-${variant}`} ref={box}>
      <button type="button" className={`more-trigger${n ? ' has' : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(o => !o)}>
        <Icon name="sliders" /><span>מסננים נוספים</span>{n > 0 && <span className="more-n" aria-label={`${n} פעילים`}>{n}</span>}
      </button>
      {open && <>
        {sheet && <div className="more-scrim" onClick={() => setOpen(false)} />}
        <div className={`more-pop${sheet ? ' is-sheet' : ''}`} role="dialog" aria-label="מסננים נוספים">
          {sheet && <span className="dp-grab" aria-hidden="true" />}
          <div className="more-head">
            <b>מסננים נוספים</b>
            <button type="button" className="icon-btn" aria-label="סגירה" onClick={() => setOpen(false)}><Icon name="x" /></button>
          </div>
          <div className="more-body">
            <fieldset>
              <legend>מחיר ליחידה</legend>
              <div className="more-range">
                <label><span>מ־</span><input type="number" inputMode="numeric" min={0} placeholder="₪0" value={m.min ?? ''} onChange={e => set({ min: num(e.target.value) })} /></label>
                <span aria-hidden="true">–</span>
                <label><span>עד</span><input type="number" inputMode="numeric" min={0} placeholder="ללא הגבלה" value={m.max ?? ''} onChange={e => set({ max: num(e.target.value) })} /></label>
              </div>
              <div className="fchips">{PRICES.map(([l, a, b]) => chip(m.min === a && m.max === b, l, () => set(m.min === a && m.max === b ? { min: null, max: null } : { min: a, max: b })))}</div>
            </fieldset>

            <fieldset>
              <legend>מרחק {s.near ? `מ${s.region.slice(2)}` : 'ממך'}</legend>
              <div className="fchips">
                {chip(m.maxKm === null, 'כל מרחק', () => set({ maxKm: null }))}
                {KMS.map(k => chip(m.maxKm === k, `עד ${k} ק״מ`, () => set({ maxKm: k }), !s.origin))}
              </div>
              {!s.origin && (
                <p className="more-hint">כדי לסנן לפי מרחק, <button type="button" className="link-btn" onClick={() => s.locate()}>שתפו מיקום</button> או בחרו יישוב בחיפוש.</p>
              )}
            </fieldset>

            <fieldset>
              <legend>דירוג</legend>
              <div className="fchips">
                {chip(m.minRating === null, 'הכול', () => set({ minRating: null }))}
                {[4.5, 4.8].map(r => chip(m.minRating === r, `${r}+ ★`, () => set({ minRating: r })))}
              </div>
            </fieldset>

            <fieldset>
              <legend>בעלי הפריט</legend>
              <label className="check"><input type="checkbox" checked={m.verified} onChange={e => set({ verified: e.target.checked })} /><span>רק משכירים מאומתים</span></label>
              <label className="check"><input type="checkbox" checked={m.fast} onChange={e => set({ fast: e.target.checked })} /><span>עונים תוך שעה</span></label>
            </fieldset>

            <fieldset>
              <legend>מיון</legend>
              <div className="fchips">{SORTS.map(([k, l]) => chip(m.sort === k, l, () => set({ sort: k }), k === 'near' && !s.origin))}</div>
            </fieldset>
          </div>
          <div className="more-foot">
            <button type="button" className="dp-clear" disabled={!n} onClick={() => s.setMore(NO_MORE)}>ניקוי</button>
            <button type="button" className="dp-done" onClick={() => { setOpen(false); s.toResults(); }}>הצגת {itemsText(s.pool.length)}</button>
          </div>
        </div>
      </>}
    </div>
  );
}
