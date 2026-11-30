'use client';
import dynamic from 'next/dynamic';
import { useRef } from 'react';
import { CAT, REGIONS, type Item } from '@/lib/data';
import { useStore } from '@/lib/store';
import { copiesOf, useLoop } from '@/lib/useLoop';
import { Card } from './Card';
import { Icon } from './Icon';
import { MoreFilters } from './MoreFilters';
import { ScrollButton } from './ScrollButton';
import { rangeText } from './DatePicker';

// Leaflet touches `window`, so the map only loads in the browser.
const MapView = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => <div className="map-wrap"><div className="map sk" aria-busy="true" aria-label="טוען מפה" /><div className="map-list sk" /></div>,
});

export function regionLabel(v: string) {
  if (!v) return 'כל הארץ';
  return v.startsWith('r:') ? REGIONS.find(r => r.id === v.slice(2))!.label : `${v.slice(2)} והסביבה`;
}

type Rail = { id: string; title: string; icon: string; meta?: 'views' | 'reviews'; pick: (l: Item[]) => Item[] };

export function Results() {
  const s = useStore();
  const rails: Rail[] = [
    { id: 'rec', title: 'ההמלצות שלנו', icon: 'award', pick: l => l.filter(i => i.featured) },
    { id: 'new', title: s.region ? `חדש להשכרה ב${regionLabel(s.region)}` : 'חדש להשכרה', icon: 'sparkle',
      pick: l => [...l].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10) },
    { id: 'views', title: 'הנצפים ביותר', icon: 'eye', meta: 'views', pick: l => [...l].sort((a, b) => b.views - a.views).slice(0, 10) },
    { id: 'rated', title: 'המדורגים הכי גבוה', icon: 'star', meta: 'reviews',
      pick: l => [...l].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews).slice(0, 10) },
  ];
  const filled = rails.map(r => ({ ...r, list: r.pick(s.pool) })).filter(r => r.list.length);
  const any = filled.length > 0;
  const view = s.filtersActive ? s.view : 'list';

  const parts: string[] = [];
  if (s.cat !== 'all') parts.push(CAT[s.cat].label);
  if (s.q.trim()) parts.push(`״${s.q.trim()}״`);
  parts.push(regionLabel(s.region));
  if (s.dates.start) parts.push(rangeText(s.dates));

  return (
    <section className="rails" id="items" aria-label="פריטים להשכרה">
      <div className="wrap">
        {s.filtersActive && (
          <div className="results-bar">
            <p className="filter-state" aria-live="polite">
              <b>{parts.join(' · ')}</b> <span className="fs-count">{s.pool.length} פריטים</span>{' '}
              <button type="button" className="link-btn" onClick={s.clearFilters}>ניקוי</button>
            </p>
            <MoreFilters variant="bar" />
            <div className="view-toggle" role="group" aria-label="תצוגת תוצאות">
              {(['list', 'map'] as const).map(v => (
                <button key={v} type="button" className={`vt-btn${view === v ? ' is-on' : ''}`} aria-pressed={view === v} onClick={() => s.setView(v)}>
                  <Icon name={v === 'list' ? 'list' : 'map'} />{v === 'list' ? 'רשימה' : 'מפה'}
                </button>
              ))}
            </div>
          </div>
        )}

        {any && view === 'list' && s.filtersActive && (
          <section className="rail" aria-labelledby="rail-all">
            <div className="rail-head"><h2 id="rail-all"><Icon name="grid" className="rail-ic" />כל התוצאות</h2></div>
            <ul className="results-grid">{s.pool.map(it => <Card key={it.id} it={it} />)}</ul>
          </section>
        )}

        {any && view === 'list' && !s.filtersActive && filled.map(r => (
          <section key={r.id} className="rail" aria-labelledby={`rail-${r.id}`}>
            <div className="rail-head">
              <h2 id={`rail-${r.id}`}><Icon name={r.icon} className="rail-ic" />{r.title}</h2>
              <div className="rail-ctrl">
                <ScrollButton target={`track-${r.id}`} dir={-1} label={`הקודם ב${r.title}`} />
                <ScrollButton target={`track-${r.id}`} dir={1} label={`הבא ב${r.title}`} />
              </div>
            </div>
            <RailTrack id={`track-${r.id}`} list={r.list} meta={r.meta} />
          </section>
        ))}

        {any && view === 'map' && <div className="map-view"><MapView pool={s.pool} region={s.region} near={s.near} /></div>}

        {!any && (
          <div className="empty">
            <p><b>לא מצאנו פריט שמתאים לחיפוש הזה.</b> נסו אזור, קטגוריה או תאריכים אחרים, או נקו את החיפוש כדי לראות את כל הפריטים.</p>
            <button className="btn-ghost" type="button" onClick={s.clearFilters}>ניקוי החיפוש</button>
          </div>
        )}
      </div>
    </section>
  );
}

/** One rail of cards, endless when it's longer than the screen. */
function RailTrack({ id, list, meta }: { id: string; list: Item[]; meta?: 'views' | 'reviews' }) {
  const row = useRef<HTMLUListElement>(null);
  const loop = useLoop(row, list.length, 4);
  return (
    <ul className="rail-track" id={id} ref={row}>
      {copiesOf(loop).map(copy => list.map((it, i) => (
        <Card key={`${copy}-${it.id}`} it={it} meta={meta} clone={copy !== 1} copyMark={i === 0 && copy > 0 ? copy : undefined} />
      )))}
    </ul>
  );
}