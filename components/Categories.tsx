'use client';
import { CATS } from '@/lib/data';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';
import { ScrollButton } from './ScrollButton';

export function Categories() {
  const s = useStore();
  return (
    <section className="cats" aria-labelledby="cats-h">
      <div className="wrap cats-wrap">
        <h2 id="cats-h" className="sr-only">קטגוריות</h2>
        <ScrollButton target="catRow" dir={-1} label="קטגוריות קודמות" className="prev" hideWhenDisabled />
        <ul className="cat-row" id="catRow">
          {CATS.map(c => (
            <li key={c.id}>
              <button className={`cat${s.cat === c.id ? ' is-active' : ''}`} type="button" aria-pressed={s.cat === c.id}
                onClick={() => s.setCat(c.id)}>
                <span className={`cat-ic ${c.media}`}><Icon name={c.icon} /></span>
                <span className="cat-name">{c.label}</span>
                {c.pilot && <span className="pill-mini">פיילוט</span>}
              </button>
            </li>
          ))}
        </ul>
        <ScrollButton target="catRow" dir={1} label="קטגוריות נוספות" className="next" hideWhenDisabled />
      </div>
    </section>
  );
}
