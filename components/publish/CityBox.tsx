'use client';
// City field of the publish form: like the main "איפה?" search, but only exact
// localities (no regions, it is an address). Typing "בנ" finds בני ברק, בני דרום,
// בני דרור... from the full CBS list. A value counts only once picked from the list.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';

type Loc = [name: string, area: string, lat: number, lon: number];
export type City = { name: string; lat: number; lon: number };

let cache: Loc[] | null = null;
const loadLocs = async () => (cache ??= (await import('@/lib/localities.json')).default as Loc[]);
// same matching as LocationBox: ignore quotes, hyphens and doubled vav/yod
const norm = (s: string) => s.replace(/[״"'׳`’]/g, '').replace(/[-–־]/g, ' ').replace(/יי/g, 'י').replace(/וו/g, 'ו').replace(/\s+/g, ' ').trim();

export function CityBox({ value, onChange, inputId, invalid, describedBy, placeholder = 'התחילו להקליד את שם היישוב' }: {
  value: City | null; onChange: (c: City | null) => void; inputId: string; invalid?: boolean; describedBy?: string; placeholder?: string;
}) {
  const [text, setText] = useState(value?.name ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [locs, setLocs] = useState<Loc[] | null>(cache);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setText(value?.name ?? ''), [value]);

  const typed = norm(text);
  const opts = useMemo(() => {
    if (!typed || !locs) return [];
    const starts: Loc[] = [], words: Loc[] = [];
    for (const l of locs) {
      const n = norm(l[0]);
      if (n.startsWith(typed)) starts.push(l);
      else if (n.split(' ').some(w => w.startsWith(typed))) words.push(l);
    }
    starts.sort((a, b) => a[0].length - b[0].length || a[0].localeCompare(b[0], 'he'));
    return [...starts, ...words].slice(0, 8);
  }, [typed, locs]);

  useEffect(() => setActive(0), [typed]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setText(value?.name ?? ''); } };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, value]);

  const pick = (l: Loc) => { onChange({ name: l[0], lat: l[2], lon: l[3] }); setText(l[0]); setOpen(false); };
  const show = () => { setOpen(true); if (!locs) loadLocs().then(setLocs); };
  const searching = open && typed && text !== value?.name;

  return (
    <div className="loc city-box" ref={box}>
      <div className="input-wrap"><Icon name="pin" />
        <input id={inputId} type="text" role="combobox" autoComplete="off" spellCheck={false} placeholder={placeholder}
          aria-expanded={!!searching} aria-controls={listId} aria-autocomplete="list" aria-invalid={invalid || undefined} aria-describedby={describedBy}
          aria-activedescendant={searching && opts[active] ? `${listId}-${active}` : undefined}
          value={text}
          onFocus={e => { show(); e.target.select(); }}
          onChange={e => { setText(e.target.value); if (value) onChange(null); show(); }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) show(); else setActive(i => Math.min(i + 1, opts.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
            else if (e.key === 'Enter' && searching && opts[active]) { e.preventDefault(); pick(opts[active]); }
            else if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); setText(value?.name ?? ''); }
            else if (e.key === 'Tab' && searching && opts[active]) pick(opts[active]);
          }} />
        {text && (
          <button type="button" className="loc-clear" aria-label="ניקוי היישוב"
            onClick={() => { onChange(null); setText(''); document.getElementById(inputId)?.focus(); }}><Icon name="x" /></button>
        )}
      </div>
      {searching && (
        <ul className="loc-list" id={listId} role="listbox" aria-label="יישובים">
          {opts.map((l, i) => (
            <li key={l[0]} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              className={`loc-opt${i === active ? ' is-active' : ''}`}
              onPointerDown={e => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(l)}>
              <span className="loc-ic place"><Icon name="pin" /></span>
              <span className="loc-txt"><b>{l[0]}</b>{l[1] && <small>{l[1]}</small>}</span>
            </li>
          ))}
          {!opts.length && <li className="loc-none" role="presentation">{locs ? 'לא מצאנו יישוב בשם הזה. בדקו את האיות.' : 'טוען יישובים…'}</li>}
        </ul>
      )}
    </div>
  );
}
