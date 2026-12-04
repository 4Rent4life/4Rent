'use client';
// The category row on the home page (an endless carousel, lib/useLoop); a tap filters the listings.
import { useRef } from 'react';
import { CATS } from '@/lib/data';
import { useStore } from '@/lib/store';
import { copiesOf, useLoop } from '@/lib/useLoop';
import { Icon } from '@/components/ui/Icon';
import { ScrollButton } from '@/components/ui/ScrollButton';

export function Categories() {
  const s = useStore();
  const row = useRef<HTMLUListElement>(null);
  const loop = useLoop(row, CATS.length);
  return (
    <section className="cats" aria-labelledby="cats-h">
      <div className="wrap cats-wrap">
        <h2 id="cats-h" className="sr-only">קטגוריות</h2>
        <ScrollButton target="catRow" dir={-1} label="קטגוריות קודמות" className="prev" hideWhenDisabled />
        <ul className="cat-row" id="catRow" ref={row}>
          {copiesOf(loop).map(copy => CATS.map((c, i) => {
            const clone = copy !== 1;   // the endless-loop copies: hidden from screen readers and Tab
            return (
              <li key={`${copy}-${c.id}`} data-copy={i === 0 && copy > 0 ? copy : undefined} aria-hidden={clone || undefined}>
                <button className={`cat${s.cat === c.id ? ' is-active' : ''}`} type="button" aria-pressed={s.cat === c.id}
                  tabIndex={clone ? -1 : undefined} onClick={() => s.setCat(c.id)}>
                  <span className={`cat-ic ${c.media}`}><Icon name={c.icon} /></span>
                  <span className="cat-name">{c.label}</span>
                </button>
              </li>
            );
          }))}
        </ul>
        <ScrollButton target="catRow" dir={1} label="קטגוריות נוספות" className="next" hideWhenDisabled />
      </div>
    </section>
  );
}
