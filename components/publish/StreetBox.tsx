'use client';
// The street box of the pickup address: suggests the streets of the chosen locality (government
// streets list, public/streets/, built by tools/streets/build.mjs) while typing. Picking a
// street fills it in and moves on to the house number box. Free typing still works: small
// localities have no street list.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';

const norm = (s: string) => s.replace(/[״"'׳`’]/g, '').replace(/[-–־]/g, ' ').replace(/יי/g, 'י').replace(/וו/g, 'ו').replace(/\s+/g, ' ').trim();

let index: Promise<Record<string, number>> | null = null;
const streetsCache = new Map<number, Promise<string[]>>();
/** The street names of one locality ([] when the list has none). */
async function streetsOf(city: string): Promise<string[]> {
  index ??= fetch('/streets/index.json').then(r => r.json()).catch(() => ({}));
  const code = (await index)[norm(city)];
  if (!code) return [];
  if (!streetsCache.has(code)) streetsCache.set(code, fetch(`/streets/${code}.json`).then(r => (r.ok ? r.json() : [])).catch(() => []));
  return streetsCache.get(code)!;
}

export function StreetBox({ city, value, onChange, inputId, nextId, invalid, describedBy }: {
  city: string | null; value: string; onChange: (v: string) => void; inputId: string; nextId: string; invalid?: boolean; describedBy?: string;
}) {
  const [streets, setStreets] = useState<string[]>([]);
  const [open, setOpen] = useState(false), [active, setActive] = useState(0);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setStreets([]); if (city) streetsOf(city).then(setStreets); }, [city]);

  // suggest while the street part is being typed (before any house number)
  const typed = norm(value);
  const opts = useMemo(() => {
    if (typed.length < 2 || /\d/.test(typed) || !streets.length) return [];
    const starts: string[] = [], words: string[] = [];
    for (const st of streets) {
      const n = norm(st);
      if (n === typed) return [];
      if (n.startsWith(typed)) starts.push(st);
      else if (n.split(' ').some(w => w.startsWith(typed))) words.push(st);
    }
    return [...starts, ...words].slice(0, 7);
  }, [typed, streets]);
  useEffect(() => setActive(0), [typed]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const shown = open && opts.length > 0;
  const pick = (st: string) => { onChange(st); setOpen(false); document.getElementById(nextId)?.focus(); };
  return (
    <div className="loc city-box" ref={box}>
      <div className="input-wrap">
        <input id={inputId} type="text" role="combobox" autoComplete="off" spellCheck={false} maxLength={200}
          placeholder={city ? 'שם הרחוב' : 'קודם יש לבחור יישוב'} disabled={!city}
          aria-expanded={shown} aria-controls={listId} aria-autocomplete="list" aria-invalid={invalid || undefined} aria-describedby={describedBy}
          aria-activedescendant={shown ? `${listId}-${active}` : undefined}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={e => { onChange(e.target.value); setOpen(true); }}
          onKeyDown={e => {
            if (!shown) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, opts.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); pick(opts[active]); }
            else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
          }} />
      </div>
      {shown && (
        <ul className="loc-list" id={listId} role="listbox" aria-label="רחובות">
          {opts.map((st, i) => (
            <li key={st} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              className={`loc-opt${i === active ? ' is-active' : ''}`}
              onPointerDown={e => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(st)}>
              <span className="loc-ic place"><Icon name="home" /></span>
              <span className="loc-txt"><b>{st}</b>{city && <small>{city}</small>}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
