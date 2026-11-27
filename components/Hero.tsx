'use client';
import { useEffect, useState } from 'react';
import { REGIONS } from '@/lib/data';
import { useStore } from '@/lib/store';
import { DatePicker } from './DatePicker';
import { Icon } from './Icon';
import { scrollToItems } from './scroll';

export function Hero() {
  const s = useStore();
  const [q, setQ] = useState(s.q);
  const [region, setRegion] = useState(s.region);
  useEffect(() => setQ(s.q), [s.q]);
  useEffect(() => setRegion(s.region), [s.region]);

  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <h1>למה לקנות משהו<br />שתשתמשו בו פעם אחת?</h1>
          <p className="lead">מקדחה לסופ״ש, אוהל לטיול או מצלמה לחתונה – שוכרים מאנשים באזור שלכם, לתאריכים שלכם, במחיר שמוצג מראש.</p>

          <form className="search" role="search" aria-label="חיפוש פריט להשכרה"
            onSubmit={e => { e.preventDefault(); s.setQ(q); s.setRegion(region); scrollToItems(); }}>
            <div className="field field-what">
              <label htmlFor="q">מה מחפשים?</label>
              <div className="input-wrap"><Icon name="search" />
                <input id="q" type="search" placeholder="מצלמה, אוהל, מקדחה…" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="region">איפה?</label>
              <div className="input-wrap"><Icon name="pin" />
                <select id="region" value={region} onChange={e => setRegion(e.target.value)}>
                  <option value="">כל הארץ</option>
                  {REGIONS.map(r => (
                    <optgroup key={r.id} label={r.label}>
                      <option value={`r:${r.id}`}>כל {r.label}</option>
                      {r.cities.map(c => <option key={c} value={`c:${c}`}>{c}</option>)}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <span className="field-label" id="whenLbl">מתי?</span>
              <DatePicker labelId="whenLbl" value={s.dates} onChange={s.setDates} />
            </div>
            <button className="search-btn" type="submit"><Icon name="search" />חיפוש</button>
          </form>
          <p className="hero-note"><Icon name="check" />משלמים רק אחרי שבעל הפריט אישר שהוא פנוי בתאריכים שלכם</p>
        </div>

        <div className="mosaic" aria-hidden="true">
          <div className="col">
            <div className="tile t-sun"><Icon name="camera" /></div>
            <div className="tile t-mint"><Icon name="tent" /></div>
            <div className="tile t-rose"><Icon name="guitar" /></div>
          </div>
          <div className="col mid">
            <div className="tile t-sky"><Icon name="bike" /></div>
            <div className="tile t-brand"><Icon name="key" /></div>
            <div className="tile t-sand"><Icon name="suitcase" /></div>
          </div>
          <div className="col">
            <div className="tile t-peach"><Icon name="drill" /></div>
            <div className="tile t-lilac"><Icon name="stroller" /></div>
            <div className="tile t-ice"><Icon name="ski" /></div>
          </div>
        </div>
      </div>
    </section>
  );
}
