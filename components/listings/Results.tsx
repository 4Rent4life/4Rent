'use client';
// The listings on the home page: carousels (recommended, new, most viewed, top rated); with
// a filter on, one grid or the map, "related" results, help when there are few, and at the end
// "עוד דברים שאולי יעניינו אותך" (a carousel of items not shown yet).
import dynamic from 'next/dynamic';
import { useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/items';
import { regionOfCity } from '@/lib/data';
import { CAT, REGIONS, type Item } from '@/lib/data';
import { useStore } from '@/lib/store';
import { copiesOf, useLoop } from '@/lib/useLoop';
import { Card } from './Card';
import { Icon } from '@/components/ui/Icon';
import { MoreFilters } from './MoreFilters';
import { ScrollButton } from '@/components/ui/ScrollButton';
import { rangeText } from '@/components/ui/DatePicker';
import { itemsText } from '@/lib/hebrew';

// Leaflet touches `window`, so the map only loads in the browser.
const MapView = dynamic(() => import('@/components/listings/MapView'), {
  ssr: false,
  loading: () => <div className="map-wrap"><div className="map sk" aria-busy="true" aria-label="טוען מפה" /><div className="map-list sk" /></div>,
});

function regionLabel(v: string) {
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
  // after search results: more to look at, not already shown (same categories first, then the most viewed)
  const more = useMemo(() => {
    if (!s.filtersActive) return [];
    const shown = new Set([...s.pool, ...s.related].map(i => i.id));
    const cats = new Set(s.pool.map(i => i.categoryId));
    return s.items.filter(i => !shown.has(i.id))
      .sort((a, b) => Number(cats.has(b.categoryId)) - Number(cats.has(a.categoryId)) || b.views - a.views).slice(0, 12);
  }, [s.filtersActive, s.pool, s.related, s.items]);
  const any = filled.length > 0;
  const view = s.filtersActive ? s.view : 'list';
  // the one grid of results (a filter is on, list view): the extra filters sit under its title and the "few results" help under the cards
  const showAll = any && view === 'list' && s.filtersActive;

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
              <b>{parts.join(' · ')}</b> <span className="fs-count">{itemsText(s.pool.length)}</span>{' '}
              <button type="button" className="link-btn" onClick={s.clearFilters}>ניקוי</button>
            </p>
            <div className="view-toggle" role="group" aria-label="תצוגת תוצאות">
              {(['list', 'map'] as const).map(v => (
                <button key={v} type="button" className={`vt-btn${view === v ? ' is-on' : ''}`} aria-pressed={view === v} onClick={() => s.setView(v)}>
                  <Icon name={v === 'list' ? 'list' : 'map'} />{v === 'list' ? 'רשימה' : 'מפה'}
                </button>
              ))}
            </div>
          </div>
        )}
        {s.filtersActive && view === 'map' && <div className="all-tools map-tools"><MoreFilters variant="bar" /></div>}

        {showAll && (
          <section className="rail" aria-labelledby="rail-all">
            <div className="rail-head"><h2 id="rail-all"><Icon name="grid" className="rail-ic" />כל התוצאות</h2></div>
            <div className="all-tools"><MoreFilters variant="bar" /></div>
            <ul className="results-grid">{s.pool.map(it => <Card key={it.id} it={it} />)}</ul>
            {s.pool.length <= 3 && <FewResults />}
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

        {view === 'list' && s.filtersActive && s.related.length > 0 && (
          <section className="rail related" aria-labelledby="rail-rel">
            <div className="rail-head">
              <h2 id="rail-rel"><Icon name="sparkle" className="rail-ic" />{s.pool.length ? 'פריטים נוספים שיכולים להתאים' : `לא מצאנו בדיוק ״${s.q.trim()}״, אולי אחד מאלה יתאים`}</h2>
            </div>
            <p className="rel-sub">מ{[...new Set(s.related.map(i => CAT[i.categoryId].label))].slice(0, 2).join(' ומ')}, באותו אזור ובאותם תאריכים</p>
            <ul className="results-grid">{s.related.map(it => <Card key={it.id} it={it} />)}</ul>
          </section>
        )}

        {view === 'list' && more.length > 0 && (
          <section className="rail" aria-labelledby="rail-more">
            <div className="rail-head">
              <h2 id="rail-more"><Icon name="eye" className="rail-ic" />עוד דברים שאולי יעניינו אותך</h2>
              <div className="rail-ctrl">
                <ScrollButton target="track-more" dir={-1} label="הקודם" />
                <ScrollButton target="track-more" dir={1} label="הבא" />
              </div>
            </div>
            <RailTrack id="track-more" list={more} />
          </section>
        )}

        {any && view === 'map' && <div className="map-view"><MapView pool={s.pool} region={s.region} near={s.near} /></div>}

        {/* few results: the help comes AFTER what there is (cards or map), never before it */}
        {s.filtersActive && s.pool.length <= 3 && !showAll && <FewResults underMap={any && view === 'map'} />}

        {!any && !s.filtersActive && (
          <div className="empty">
            <p><b>עוד אין פריטים להשכרה.</b></p>
          </div>
        )}
      </div>
    </section>
  );
}

/** Few or no results: one tap to widen the search, or an alert when something matching is listed. */
function FewResults({ underMap = false }: { underMap?: boolean }) {
  const s = useStore();
  const [saved, setSaved] = useState(false);
  const none = s.pool.length === 0;
  const regionId = s.region.startsWith('r:') ? s.region.slice(2) : s.region.startsWith('c:') ? regionOfCity(s.region.slice(2))?.id ?? null : null;
  // what the alert is for: the chosen category; in a free search the word that was searched
  const word = s.cat === 'all' ? s.q.trim() : '';
  const catId = s.cat !== 'all' ? s.cat : null;
  const canSave = !!(word || catId);
  const save = () => s.requireLogin(async () => {
    const c = supabase();
    if (!c || !canSave) return;
    const { error } = await c.from('search_alerts').insert({ q: word, category_id: catId, region_id: regionId });
    if (error && !/duplicate|unique/i.test(error.message)) { s.toast('ההתראה לא נשמרה. נסו שוב', 'err'); return; }
    setSaved(true);
    s.toast('נשמר בפריטים שאהבתי. נעדכן על כל פריט חדש');
  }, 'כדי לקבל התראה צריך להתחבר קודם.');
  const widen: { label: string; run: () => void }[] = [];
  if (s.region) widen.push({ label: 'בכל הארץ', run: () => s.setPlace({ value: '', near: null }) });
  if (s.dates.start) widen.push({ label: 'בלי תאריכים', run: () => s.setDates({ start: null, end: null }) });
  return (
    <div className={`few${none ? ' is-none' : ''}${underMap ? ' few-map' : ''}`} role="status">
      <p className="few-t"><b>{none ? 'לא מצאנו פריט שמתאים בדיוק.' : 'רק מעט פריטים מתאימים.'}</b> {widen.length ? 'רוצים לראות יותר?' : ''}</p>
      {widen.length > 0 && <div className="few-btns">{widen.map(w => <button key={w.label} type="button" className="fchip" onClick={w.run}>{w.label}</button>)}</div>}
      {canSave && <button type="button" className="few-alert" disabled={saved} onClick={save}>
        <Icon name={saved ? 'check' : 'bell'} />{saved ? 'נשמר. נעדכן אותך כשיתפרסם' : 'קבלו התראה כשיתפרסם פריט מתאים'}
      </button>}
    </div>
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