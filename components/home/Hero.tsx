'use client';
// The home page hero: headline, the one search box (what / where / when, "מסננים נוספים") and
// the colour tiles.
import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { DatePicker } from '@/components/ui/DatePicker';
import { TitleSuggest } from '@/components/listings/TitleSuggest';
import { RecentSearches } from '@/components/listings/RecentSearches';
import { Icon } from '@/components/ui/Icon';
import { LocationBox, type Place } from './LocationBox';
import { MoreFilters } from '@/components/listings/MoreFilters';

export function Hero() {
  const s = useStore();
  const [q, setQ] = useState(s.q);
  const [place, setPlace] = useState<Place>({ value: s.region, near: s.near });
  useEffect(() => setQ(s.q), [s.q]);
  const [qFocus, setQFocus] = useState(false);   // an empty, focused box shows "חיפושים אחרונים"
  useEffect(() => setPlace({ value: s.region, near: s.near }), [s.region, s.near]);

  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          {/* phones: the header is hidden on the home page, so the logo and "איך זה עובד" sit here */}
          <div className="hero-top">
            <a href="/" className="hero-logo" aria-label="4Rent – לעמוד הבית" onClick={e => { e.preventDefault(); s.resetHome(); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="brand-crop"><img src="/logo.jpeg" alt="4Rent – השכרת פריטים בין אנשים" width={234} height={234} /></span>
            </a>
            <button type="button" className="hero-how" onClick={() => s.open('guide', 'steps')}>איך זה עובד?</button>
          </div>
          <h1>למה לקנות משהו<br />שתשתמשו בו פעם אחת?</h1>
          <p className="lead">שוכרים מאנשים באזור שלכם, לתאריכים שלכם במחיר שמתאים לכם</p>

          <form className="search" role="search" aria-label="חיפוש פריט להשכרה"
            onSubmit={e => { e.preventDefault(); s.setQ(q); s.setPlace(place); s.toResults(); }}>
            <div className="field field-what">
              <label htmlFor="q">מה מחפשים?</label>
              <div className="input-wrap"><Icon name="search" />
                <input id="q" type="search" placeholder="מצלמה, אוהל…" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} onFocus={() => setQFocus(true)} onBlur={() => setQFocus(false)} />
              </div>
              <TitleSuggest text={q} onPick={t => { setQ(t); s.setQ(t); s.setPlace(place); s.toResults(); }} />
              <RecentSearches show={qFocus && !q.trim()} onPick={t => { setQ(t); s.setQ(t); s.setPlace(place); (document.activeElement as HTMLElement | null)?.blur(); s.toResults(); }} />
            </div>
            <div className="field">
              <label htmlFor="region">איפה?</label>
              <LocationBox inputId="region" value={place.value} onChange={setPlace} />
            </div>
            <div className="field">
              <span className="field-label" id="whenLbl">מתי?</span>
              <DatePicker labelId="whenLbl" value={s.dates} onChange={s.setDates} />
            </div>
            <button className="search-btn" type="submit"><Icon name="search" />חיפוש</button>
            <div className="search-foot"><MoreFilters variant="search" /></div>
          </form>
        </div>

        <div className="mosaic" aria-hidden="true">
          <div className="col">
            <div className="tile t-sun"><Icon name="camera" /></div>
            <div className="tile t-mint"><Icon name="tent" /></div>
            <div className="tile t-rose"><Icon name="guitar" /></div>
          </div>
          <div className="col mid">
            <div className="tile t-sky"><Icon name="cyclist" /></div>
            <div className="tile t-brand"><Icon name="key" /></div>
            <div className="tile t-sand"><Icon name="suitcase" /></div>
          </div>
          <div className="col">
            <div className="tile t-peach"><Icon name="toolbox" /></div>
            <div className="tile t-lilac"><Icon name="stroller" /></div>
            <div className="tile t-ice"><Icon name="winter" /></div>
          </div>
        </div>
      </div>
    </section>
  );
}
