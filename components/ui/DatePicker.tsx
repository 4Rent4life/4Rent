'use client';
// Accessible RTL date-range picker. Month + year selects jump straight to that
// month. Arrow keys move by day (left = later in RTL), PageUp/PageDown by month,
// Home/End to the week's start/end, Enter selects, Esc closes.
import { scrollPageBy } from '@/lib/scroll';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useId } from 'react';
import type { DateRange } from '@/lib/store';
import { Icon } from './Icon';

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

const sod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const same = (a: Date | null, b: Date | null) => !!a && !!b && a.getTime() === b.getTime();
const short = (d: Date) => `${d.getDate()}.${d.getMonth() + 1}`;
const long = (d: Date) => `יום ${DAYS[d.getDay()]}, ${d.getDate()} ב${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

export const rangeDays = (r: DateRange) => (r.start && r.end ? Math.round((r.end.getTime() - r.start.getTime()) / 864e5) + 1 : r.start ? 1 : 0);
export const rangeText = (r: DateRange) => (!r.start ? '' : !r.end ? short(r.start) : `\u2066${short(r.start)} – ${short(r.end)}\u2069`);

export function DatePicker({ value, onChange, labelId, boxed, describedBy, placeholder = 'בחירת תאריכים', isBusy }: {
  value: DateRange; onChange: (r: DateRange) => void; labelId: string; boxed?: boolean; describedBy?: string; placeholder?: string;
  /** days the item is already taken: shown crossed out, can't be picked or spanned */
  isBusy?: (d: Date) => boolean;
}) {
  const uid = useId();
  const today = sod(new Date());
  const maxYear = today.getFullYear() + 2;
  const [isOpen, setOpen] = useState(false);
  const [view, setView] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [focus, setFocus] = useState<Date>(today);
  const [hover, setHover] = useState<Date | null>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLTableSectionElement>(null);
  const wantFocus = useRef(false);

  const clampView = (v: Date) => {
    const min = new Date(today.getFullYear(), today.getMonth(), 1), max = new Date(maxYear, 11, 1);
    return v < min ? min : v > max ? max : v;
  };
  const firstSelectable = (v: Date) => { const f = new Date(v.getFullYear(), v.getMonth(), 1); return f < today ? today : f; };

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false); setHover(null);
    if (returnFocus) trigger.current?.focus();
  }, []);

  const openIt = () => {
    const start = value.start ?? today;
    setView(new Date(start.getFullYear(), start.getMonth(), 1));
    setFocus(start);
    wantFocus.current = true;
    setOpen(true);
  };

  // position: below the field (scroll the page a little if needed); phones get a bottom sheet
  const place = useCallback(() => {
    if (!trigger.current || !pop.current) return;
    if (window.innerWidth < 600) { setSheet(true); setPos(null); return; }
    setSheet(false);
    const r = trigger.current.getBoundingClientRect();
    const w = pop.current.offsetWidth, h = pop.current.offsetHeight;
    let top = r.bottom + 8;
    if (top + h > window.innerHeight - 8 && r.top - h - 8 > 8) top = r.top - h - 8;
    top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
    const right = Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - w - 8));
    setPos({ top, right });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen || !trigger.current || !pop.current) return;
    if (window.innerWidth >= 600 && !trigger.current.closest('dialog')) {
      const r = trigger.current.getBoundingClientRect();
      const overflow = r.bottom + 8 + pop.current.offsetHeight + 12 - window.innerHeight;
      if (overflow > 0) scrollPageBy({ top: overflow, behavior: 'instant' as ScrollBehavior });
    }
    place();
  }, [isOpen, place]);

  useEffect(() => {
    if (!isOpen) return;
    const onScroll = () => place();
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !trigger.current?.contains(t)) close(false);
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    const id = setTimeout(() => document.addEventListener('pointerdown', outside), 0);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      clearTimeout(id);
      document.removeEventListener('pointerdown', outside);
    };
  }, [isOpen, place, close]);

  // keep keyboard focus on the focused day after each render
  useEffect(() => {
    if (!isOpen || !wantFocus.current) return;
    wantFocus.current = false;
    grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus({ preventScroll: true });
  });

  const spansBusy = (a: Date, b: Date) => { if (!isBusy) return false; for (let x = a; x <= b; x = addDays(x, 1)) if (isBusy(x)) return true; return false; };
  const pick = (d: Date) => {
    if (d < today || isBusy?.(d)) return;
    setFocus(d); wantFocus.current = true;
    // a range can't run over a taken day: start again from the tapped day instead
    if (!value.start || value.end || d < value.start || spansBusy(value.start, d)) onChange({ start: d, end: null });
    else onChange({ start: value.start, end: d });
    setHover(null);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = { ArrowRight: -1, ArrowLeft: 1, ArrowUp: -7, ArrowDown: 7 };
    let d: Date | null = null;
    if (e.key in map) d = addDays(focus, map[e.key]);
    else if (e.key === 'Home') d = addDays(focus, -focus.getDay());
    else if (e.key === 'End') d = addDays(focus, 6 - focus.getDay());
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const v = clampView(new Date(view.getFullYear(), view.getMonth() + (e.key === 'PageUp' ? -1 : 1), 1));
      const last = new Date(v.getFullYear(), v.getMonth() + 1, 0).getDate();
      let nd = new Date(v.getFullYear(), v.getMonth(), Math.min(focus.getDate(), last));
      if (nd < today) nd = today;
      d = nd;
    } else return;
    e.preventDefault();
    if (d < today) d = today;
    if (d.getFullYear() > maxYear) return;
    setFocus(d); setView(new Date(d.getFullYear(), d.getMonth(), 1));
    if (value.start && !value.end) setHover(d);
    wantFocus.current = true;
  };

  // grid
  const y = view.getFullYear(), m = view.getMonth();
  const first = new Date(y, m, 1), daysIn = new Date(y, m + 1, 0).getDate();
  const focusInView = focus.getMonth() === m && focus.getFullYear() === y ? focus : firstSelectable(view);
  const a = value.start, b = value.end ?? hover;
  const cells: (Date | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(y, m, i + 1))];
  while (cells.length < 42) cells.push(null);   // always six rows, so every month has the same height
  const rows: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));

  const hint = !value.start ? 'בחרו תאריך התחלה' : !value.end ? 'עכשיו בחרו תאריך סיום' : 'התאריכים נבחרו. אפשר ללחוץ ״אישור״';
  const days = rangeDays(value);
  const summary = value.start ? (value.end ? `\u2066${short(value.start)} – ${short(value.end)}\u2069 · ${days} ימים` : `מ-${short(value.start)}`) : '';
  const yearOpts = Array.from({ length: maxYear - today.getFullYear() + 1 }, (_, i) => today.getFullYear() + i);
  const valId = `${uid}-val`;

  return (
    <>
      <button ref={trigger} type="button" className={`date-trigger${boxed ? ' boxed' : ''}`}
        aria-labelledby={`${labelId} ${valId}`} aria-describedby={describedBy} aria-haspopup="dialog" aria-expanded={isOpen}
        onClick={() => (isOpen ? close(false) : openIt())}>
        <Icon name="cal" /><span id={valId} className={`dt-val${value.start ? ' has-value' : ''}`}>{rangeText(value) || placeholder}</span>
      </button>
      {isOpen && (
        <div ref={pop} className={`dp${sheet ? ' dp-sheet' : ''}`} role="dialog" aria-label="בחירת תאריכי השכרה"
          style={pos ? { top: pos.top, right: pos.right, left: 'auto' } : sheet ? undefined : { visibility: 'hidden', top: 0, right: 0 }}
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(true); } }}>
          <div className="dp-grab" aria-hidden="true" />
          <div className="dp-head">
            <button type="button" className="dp-nav" aria-label="החודש הקודם" disabled={y === today.getFullYear() && m === today.getMonth()}
              onClick={() => { const v = clampView(new Date(y, m - 1, 1)); setView(v); setFocus(firstSelectable(v)); }}><Icon name="chev-r" /></button>
            <div className="dp-selects">
              <label className="sr-only" htmlFor={`${uid}-m`}>חודש</label>
              <select id={`${uid}-m`} className="dp-month" value={m}
                onChange={e => { const v = clampView(new Date(y, +e.target.value, 1)); setView(v); setFocus(firstSelectable(v)); }}>
                {MONTHS.map((name, i) => <option key={i} value={i} disabled={y === today.getFullYear() && i < today.getMonth()}>{name}</option>)}
              </select>
              <label className="sr-only" htmlFor={`${uid}-y`}>שנה</label>
              <select id={`${uid}-y`} className="dp-year" value={y}
                onChange={e => { const v = clampView(new Date(+e.target.value, m, 1)); setView(v); setFocus(firstSelectable(v)); }}>
                {yearOpts.map(yy => <option key={yy} value={yy}>{yy}</option>)}
              </select>
            </div>
            <button type="button" className="dp-nav" aria-label="החודש הבא" disabled={y === maxYear && m === 11}
              onClick={() => { const v = clampView(new Date(y, m + 1, 1)); setView(v); setFocus(firstSelectable(v)); }}><Icon name="chev-l" /></button>
          </div>
          <p className="dp-hint" aria-live="polite">{hint}</p>
          <table className="dp-grid" role="grid">
            <thead><tr>{DAYS_SHORT.map((d, i) => <th key={i} scope="col" abbr={DAYS[i]}>{d}</th>)}</tr></thead>
            <tbody ref={grid} onKeyDown={onKey}
              onMouseOver={e => {
                const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-t]');
                if (value.start && !value.end && t) setHover(new Date(+t.dataset.t!));
              }}>
              {rows.map((row, ri) => (
                <tr key={ri}>{row.map((d, ci) => {
                  if (!d) return <td key={ci} role="gridcell" className="dp-blank" />;
                  const busyDay = !!isBusy?.(d) && d >= today;
                  const past = d < today || busyDay;
                  const t = d.getTime();
                  const inRange = !!(a && b && t > a.getTime() && t < b.getTime());
                  const previewEnd = !!(a && !value.end && hover && t === hover.getTime() && t > a.getTime());
                  const cls = ['dp-day', same(d, today) && 'is-today', same(d, value.start) && 'is-start', same(d, value.end) && 'is-end',
                    inRange && 'in-range', previewEnd && 'is-preview-end', busyDay && 'is-busy'].filter(Boolean).join(' ');
                  let label = long(d);
                  if (same(d, today)) label += ', היום';
                  if (same(d, value.start)) label += ', תאריך התחלה';
                  if (same(d, value.end)) label += ', תאריך סיום';
                  if (busyDay) label += ', תפוס'; else if (past) label += ', לא זמין';
                  return (
                    <td key={ci} role="gridcell" aria-selected={same(d, value.start) || same(d, value.end)}>
                      <button type="button" className={cls} data-t={t} tabIndex={same(d, focusInView) ? 0 : -1}
                        aria-label={label} aria-disabled={past || undefined} onClick={() => pick(d)}>{d.getDate()}</button>
                    </td>
                  );
                })}</tr>
              ))}
            </tbody>
          </table>
          {isBusy && <p className="dp-legend"><span className="dp-legend-busy" aria-hidden="true">12</span>תפוס</p>}
          <div className="dp-foot">
            <span className="dp-summary">{summary}</span>
            <button type="button" className="dp-clear" onClick={() => onChange({ start: null, end: null })}>ניקוי</button>
            <button type="button" className="dp-done" onClick={() => close(true)}>אישור</button>
          </div>
        </div>
      )}
    </>
  );
}
