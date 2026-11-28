'use client';
// "איפה?" box: empty → the general areas; typing → localities whose name (or a
// word in it) starts with what was typed, from the full CBS list in
// lib/localities.json (loaded on first focus).
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { REGIONS } from '@/lib/data';
import type { LatLon } from '@/lib/geo';
import { Icon } from './Icon';

export type Place = { value: string; near: LatLon | null };   // value: '' | 'r:<id>' | 'c:<name>'
type Loc = [name: string, area: string, lat: number, lon: number];
type Opt = { value: string; label: string; sub: string; near: LatLon | null; kind: 'all' | 'region' | 'place' };

let cache: Loc[] | null = null;
const loadLocs = async () => (cache ??= (await import('@/lib/localities.json')).default as Loc[]);

// compare without quotes, hyphens and doubled vav/yod, so בני עיש finds בני עי"ש
const norm = (s: string) => s.replace(/[״"'׳`’]/g, '').replace(/[-–־]/g, ' ').replace(/יי/g, 'י').replace(/וו/g, 'ו').replace(/\s+/g, ' ').trim();

const ALL: Opt = { value: '', label: 'כל הארץ', sub: '', near: null, kind: 'all' };
const AREAS: Opt[] = REGIONS.map(r => ({ value: `r:${r.id}`, label: r.label, sub: r.cities.slice(0, 3).join(', '), near: null, kind: 'region' }));

export function labelOf(value: string) {
  if (!value) return '';
  return value.startsWith('r:') ? REGIONS.find(r => r.id === value.slice(2))?.label ?? '' : value.slice(2);
}

export function LocationBox({ value, onChange, inputId }: { value: string; onChange: (p: Place) => void; inputId: string }) {
  const [text, setText] = useState(labelOf(value));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [locs, setLocs] = useState<Loc[] | null>(cache);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setText(labelOf(value)), [value]);

  const typed = norm(text);
  const showingChoice = text === labelOf(value);     // the box shows the current choice, not a search
  const opts = useMemo<Opt[]>(() => {
    if (!typed || showingChoice) return [ALL, ...AREAS];
    const areas = AREAS.filter(a => norm(a.label).split(' ').some(w => w.startsWith(typed)) || norm(a.label).startsWith(typed));
    const starts: Opt[] = [], words: Opt[] = [];
    for (const [name, area, lat, lon] of locs ?? []) {
      const n = norm(name);
      const o: Opt = { value: `c:${name}`, label: name, sub: area, near: [lat, lon], kind: 'place' };
      if (n.startsWith(typed)) starts.push(o);
      else if (n.split(' ').some(w => w.startsWith(typed))) words.push(o);
    }
    return [...areas, ...starts, ...words].slice(0, 8);
  }, [typed, showingChoice, locs]);

  useEffect(() => setActive(0), [typed]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setText(labelOf(value)); } };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, value]);

  const pick = (o: Opt) => { onChange({ value: o.value, near: o.near }); setText(o.kind === 'all' ? '' : o.label); setOpen(false); };
  const show = () => { setOpen(true); if (!locs) loadLocs().then(setLocs); };

  return (
    <div className="loc" ref={box}>
      <div className="input-wrap"><Icon name="pin" />
        <input id={inputId} type="text" role="combobox" autoComplete="off" spellCheck={false} placeholder="כל הארץ, אזור או יישוב"
          aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={open && opts[active] ? `${listId}-${active}` : undefined}
          value={text}
          onFocus={e => { show(); e.target.select(); }}
          onChange={e => { setText(e.target.value); show(); }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) show(); else setActive(i => Math.min(i + 1, opts.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
            else if (e.key === 'Enter' && open && opts[active]) { e.preventDefault(); pick(opts[active]); }
            else if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); setText(labelOf(value)); }
            else if (e.key === 'Tab' && open) { if (typed && !showingChoice && opts[0]) pick(opts[active] ?? opts[0]); else setOpen(false); }
          }} />
        {text && (
          <button type="button" className="loc-clear" aria-label="ניקוי המיקום"
            onClick={() => { onChange({ value: '', near: null }); setText(''); document.getElementById(inputId)?.focus(); }}><Icon name="x" /></button>
        )}
      </div>
      {open && (
        <ul className="loc-list" id={listId} role="listbox" aria-label="אזורים ויישובים">
          {!typed || showingChoice ? <li className="loc-head" role="presentation">אזורים</li> : null}
          {opts.map((o, i) => (
            <li key={o.value || 'all'} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              className={`loc-opt${i === active ? ' is-active' : ''}`}
              onPointerDown={e => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(o)}>
              <span className={`loc-ic ${o.kind}`}><Icon name={o.kind === 'place' ? 'pin' : o.kind === 'all' ? 'map' : 'grid'} /></span>
              <span className="loc-txt"><b>{o.label}</b>{o.sub && <small>{o.sub}</small>}</span>
            </li>
          ))}
          {typed && !showingChoice && !opts.length && <li className="loc-none" role="presentation">{locs ? 'לא מצאנו יישוב בשם הזה' : 'טוען יישובים…'}</li>}
        </ul>
      )}
    </div>
  );
}
