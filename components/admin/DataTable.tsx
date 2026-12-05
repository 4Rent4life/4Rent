'use client';
// One table for every admin list: search, sort by any sortable column (click the
// header: first click newest / highest first, again to reverse, a third time to
// clear), filter any filterable column (the funnel button opens a checklist),
// active filters as removable chips with "ניקוי הכל", and pages. The state is
// kept per table for the session, so coming back from a detail page keeps it.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

export type Col<T> = {
  key: string;
  label: string;
  render: (r: T) => ReactNode;
  sort?: 'text' | 'number' | 'date';
  value?: (r: T) => string | number | null;            // what to sort by
  filter?: (r: T) => string | string[];                // the value(s) to filter on
  filterLabel?: (v: string) => string;                 // how a filter value is shown
  filterOrder?: string[];                              // preferred order of the values
  align?: 'end';
  nowrap?: boolean;
};
type Sort = { key: string; dir: 'asc' | 'desc' } | null;
type State = { q: string; sort: Sort; filters: Record<string, string[]>; page: number; size: number };

const SORT_TEXT = {
  date: { desc: 'מהחדש לישן', asc: 'מהישן לחדש' },
  number: { desc: 'מהגבוה לנמוך', asc: 'מהנמוך לגבוה' },
  text: { asc: 'א׳ עד ת׳', desc: 'ת׳ עד א׳' },
} as const;

export function DataTable<T>({ id, rows, cols, rowKey, onRow, rowLabel, search, searchLabel = 'חיפוש בטבלה', initial, defaults, toolbar, empty = 'אין תוצאות', loading }: {
  id: string; rows: T[]; cols: Col<T>[]; rowKey: (r: T) => string | number;
  onRow?: (r: T) => void; rowLabel?: (r: T) => string;
  search?: (r: T) => string; searchLabel?: string;
  initial?: Partial<State> | null;    // from a link (e.g. ?f.status=requested): wins over the saved state
  defaults?: Partial<State>;          // first visit only
  toolbar?: ReactNode; empty?: string; loading?: boolean;
}) {
  const storeKey = `4rent:adminTable:${id}`;
  const [st, setSt] = useState<State>(() => {
    const base: State = { q: '', sort: null, filters: {}, page: 0, size: 25 };
    if (initial) return { ...base, ...initial, page: 0 };
    try { const saved = sessionStorage.getItem(storeKey); if (saved) return { ...base, ...JSON.parse(saved) }; } catch { /* private mode */ }
    return { ...base, ...defaults };
  });
  useEffect(() => { try { sessionStorage.setItem(storeKey, JSON.stringify(st)); } catch { /* private mode */ } }, [st, storeKey]);
  const set = (p: Partial<State>) => setSt(s => ({ ...s, page: 0, ...p }));

  const shown = useMemo(() => {
    const q = st.q.trim().toLowerCase();
    let list = rows.filter(r => {
      if (q && search && !search(r).toLowerCase().includes(q)) return false;
      for (const [k, vals] of Object.entries(st.filters)) {
        if (!vals.length) continue;
        const c = cols.find(x => x.key === k);
        if (!c?.filter) continue;
        const v = c.filter(r);
        if (!(Array.isArray(v) ? v : [v]).some(x => vals.includes(x))) return false;
      }
      return true;
    });
    const c = st.sort && cols.find(x => x.key === st.sort!.key);
    if (c?.value) {
      const dir = st.sort!.dir === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => {
        const x = c.value!(a), y = c.value!(b);
        if (x === null || x === '') return 1;
        if (y === null || y === '') return -1;
        return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'he')) * dir;
      });
    }
    return list;
  }, [rows, st.q, st.filters, st.sort, cols, search]);

  const pages = Math.max(1, Math.ceil(shown.length / st.size));
  const page = Math.min(st.page, pages - 1);
  const slice = shown.slice(page * st.size, page * st.size + st.size);
  const active = Object.entries(st.filters).filter(([, v]) => v.length);
  // the table's own default order is not a filter: no chip for it
  const customSort = !!st.sort && !(defaults?.sort && defaults.sort.key === st.sort.key && defaults.sort.dir === st.sort.dir);
  const anything = !!st.q || active.length > 0 || customSort;

  const cycleSort = (c: Col<T>) => {
    const first: 'asc' | 'desc' = c.sort === 'text' ? 'asc' : 'desc';
    const cur = st.sort?.key === c.key ? st.sort.dir : null;
    set({ sort: !cur ? { key: c.key, dir: first } : cur === first ? { key: c.key, dir: first === 'asc' ? 'desc' : 'asc' } : null });
  };

  return (
    <div className="dt">
      <div className="dt-bar">
        {search && (
          <div className="dt-search">
            <Icon name="search" />
            <input type="search" value={st.q} onChange={e => set({ q: e.target.value })} placeholder={searchLabel} aria-label={searchLabel} />
          </div>
        )}
        {toolbar}
        <span className="dt-count" aria-live="polite">{loading ? 'טוען…' : shown.length === rows.length ? `${rows.length.toLocaleString('he-IL')} שורות` : `${shown.length.toLocaleString('he-IL')} מתוך ${rows.length.toLocaleString('he-IL')}`}</span>
      </div>

      {anything && (
        <div className="dt-chips" aria-label="סינון ומיון פעילים">
          {st.q && <Chip onClear={() => set({ q: '' })}>חיפוש: ״{st.q}״</Chip>}
          {active.map(([k, vals]) => {
            const c = cols.find(x => x.key === k);
            const lab = (v: string) => c?.filterLabel?.(v) ?? v;
            return <Chip key={k} onClear={() => set({ filters: { ...st.filters, [k]: [] } })}>{c?.label}: {vals.map(lab).join(', ')}</Chip>;
          })}
          {customSort && (() => {
            const c = cols.find(x => x.key === st.sort!.key);
            return c?.sort ? <Chip onClear={() => set({ sort: defaults?.sort ?? null })}>מיון: {c.label}, {SORT_TEXT[c.sort][st.sort!.dir]}</Chip> : null;
          })()}
          <button type="button" className="dt-clear" onClick={() => set({ q: '', filters: {}, sort: defaults?.sort ?? null })}><Icon name="x" />ניקוי הכל</button>
        </div>
      )}

      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              {cols.map(c => {
                const dir = st.sort?.key === c.key ? st.sort.dir : null;
                return (
                  <th key={c.key} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : c.sort ? 'none' : undefined} className={c.align === 'end' ? 'end' : undefined}>
                    <span className="th">
                      {c.sort ? (
                        <button type="button" className={`th-sort${dir ? ' on' : ''}`} onClick={() => cycleSort(c)}
                          title={dir ? `ממוין ${SORT_TEXT[c.sort][dir]}. לחיצה משנה` : `מיון לפי ${c.label}`}>
                          {c.label}<SortIcon dir={dir} />
                        </button>
                      ) : <span>{c.label}</span>}
                      {c.filter && <FilterMenu col={c} rows={rows} value={st.filters[c.key] ?? []} onChange={v => set({ filters: { ...st.filters, [c.key]: v } })} />}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading && Array.from({ length: 6 }, (_, i) => <tr key={`sk${i}`} className="dt-sk"><td colSpan={cols.length}><span className="adm-sk" style={{ display: 'block', height: 22 }} /></td></tr>)}
            {!loading && slice.map(r => (
              <tr key={rowKey(r)} tabIndex={onRow ? 0 : undefined} aria-label={onRow && rowLabel ? rowLabel(r) : undefined}
                onClick={e => { if (onRow && !(e.target as HTMLElement).closest('a,button,input,select,label')) onRow(r); }}
                onKeyDown={(e: KeyboardEvent) => { if (onRow && e.key === 'Enter' && e.target === e.currentTarget) onRow(r); }}
                className={onRow ? 'click' : undefined}>
                {cols.map(c => <td key={c.key} className={`${c.align === 'end' ? 'end ' : ''}${c.nowrap ? 'num' : ''}`}>{c.render(r)}</td>)}
              </tr>
            ))}
            {!loading && !slice.length && (
              <tr><td colSpan={cols.length} className="adm-empty">{empty}{anything && <> · <button type="button" className="adm-link dt-inline" onClick={() => set({ q: '', filters: {}, sort: defaults?.sort ?? null })}>ניקוי הסינון</button></>}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {!loading && shown.length > 25 && (
        <div className="adm-pager">
          <label className="dt-size">שורות בעמוד
            <select className="adm-filter" value={st.size} onChange={e => set({ size: Number(e.target.value) })}>{[25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" className="adm-btn" disabled={page === 0} onClick={() => setSt(s => ({ ...s, page: page - 1 }))}>הקודם</button>
            <span>עמוד {page + 1} מתוך {pages}</span>
            <button type="button" className="adm-btn" disabled={page + 1 >= pages} onClick={() => setSt(s => ({ ...s, page: page + 1 }))}>הבא</button>
          </span>
        </div>
      )}
    </div>
  );
}

const Chip = ({ children, onClear }: { children: ReactNode; onClear: () => void }) => (
  <span className="dt-chip">{children}<button type="button" onClick={onClear} aria-label={`הסרה: ${typeof children === 'string' ? children : 'סינון'}`}><Icon name="x" /></button></span>
);

function SortIcon({ dir }: { dir: 'asc' | 'desc' | null }) {
  return (
    <svg viewBox="0 0 10 14" style={{ width: 9, height: 13, flex: 'none' }} aria-hidden="true">
      <path d="M5 1 L9 5 H1 Z" fill="currentColor" opacity={dir === 'asc' ? 1 : 0.3} stroke="none" />
      <path d="M5 13 L9 9 H1 Z" fill="currentColor" opacity={dir === 'desc' ? 1 : 0.3} stroke="none" />
    </svg>
  );
}

function FilterMenu<T>({ col, rows, value, onChange }: { col: Col<T>; rows: T[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false), [find, setFind] = useState('');
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) { const v = col.filter!(r); for (const x of Array.isArray(v) ? v : [v]) if (x !== '') m.set(x, (m.get(x) ?? 0) + 1); }
    const order = col.filterOrder ?? [];
    return [...m.entries()].sort((a, b) => {
      const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      return b[1] - a[1];
    });
  }, [rows, col]);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    const shut = () => setOpen(false);
    document.addEventListener('mousedown', out); window.addEventListener('resize', shut);
    box.current?.querySelector<HTMLElement>('input')?.focus();
    return () => { document.removeEventListener('mousedown', out); window.removeEventListener('resize', shut); };
  }, [open]);
  const close = () => { setOpen(false); btn.current?.focus(); };
  const lab = (v: string) => col.filterLabel?.(v) ?? v;
  const list = counts.filter(([v]) => !find || lab(v).includes(find));
  return (
    <span className="dt-filter">
      <button ref={btn} type="button" className={`th-filter${value.length ? ' on' : ''}`} aria-expanded={open} aria-haspopup="true"
        aria-label={`סינון לפי ${col.label}${value.length ? `, ${value.length} נבחרו` : ''}`} title={`סינון לפי ${col.label}`} onClick={() => { const r = btn.current?.getBoundingClientRect(); if (r) setPos({ top: r.bottom + 6, right: Math.min(Math.max(8, window.innerWidth - r.right - 4), window.innerWidth - 258) }); setOpen(o => !o); }}>
        <Icon name="sliders" />{value.length > 0 && <b>{value.length}</b>}
      </button>
      {open && (
        <div ref={box} className="dt-menu" role="group" style={pos ? { top: pos.top, right: pos.right } : undefined} aria-label={`סינון לפי ${col.label}`} onKeyDown={e => { if (e.key === 'Escape') close(); }}>
          {counts.length > 8 && <input type="search" className="adm-filter" placeholder="חיפוש ברשימה" value={find} onChange={e => setFind(e.target.value)} aria-label="חיפוש ברשימה" />}
          <ul>
            {list.map(([v, n]) => (
              <li key={v}><label>
                <input type="checkbox" checked={value.includes(v)} onChange={e => onChange(e.target.checked ? [...value, v] : value.filter(x => x !== v))} />
                <span>{lab(v)}</span><small>{n}</small>
              </label></li>
            ))}
            {!list.length && <li className="adm-empty" style={{ padding: 10 }}>אין ערכים</li>}
          </ul>
          <div className="dt-menu-foot">
            <button type="button" className="adm-link dt-inline" disabled={!value.length} onClick={() => onChange([])}>ניקוי</button>
            <button type="button" className="adm-btn" style={{ height: 32 }} onClick={close}>סגירה</button>
          </div>
        </div>
      )}
    </span>
  );
}
