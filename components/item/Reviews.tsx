'use client';
// Stars and the list of reviews (item page and owner page).
import Link from 'next/link';
import { useState } from 'react';
import { reviewDate, type Review } from '@/lib/reviews';
import { Icon } from '@/components/ui/Icon';

function Stars({ n }: { n: number }) {
  return <span className="stars" role="img" aria-label={`${n} מתוך 5 כוכבים`}>{[1, 2, 3, 4, 5].map(i => <Icon key={i} name="star" className={i <= n ? 'on' : ''} />)}</span>;
}

export function Reviews({ list, title, showItem, demo }: { list: Review[]; title: string; showItem?: boolean; demo?: boolean }) {
  const [shown, setShown] = useState(4);
  if (!list.length) return (
    <section className="reviews" aria-labelledby="revTitle">
      <h2 id="revTitle">{title}</h2>
      <p className="muted">עוד אין ביקורות. הביקורת הראשונה תופיע כאן אחרי ההשכרה הראשונה.</p>
    </section>
  );
  const avg = list.reduce((a, r) => a + r.rating, 0) / list.length;
  const dist = [5, 4, 3, 2, 1].map(n => list.filter(r => r.rating === n).length);
  return (
    <section className="reviews" aria-labelledby="revTitle">
      <h2 id="revTitle">{title}</h2>
      <div className="rev-summary">
        <div className="rev-avg"><b>{avg.toFixed(1)}</b><Stars n={Math.round(avg)} /><span>{list.length} ביקורות</span></div>
        <ul className="rev-bars" aria-label="התפלגות הדירוגים">
          {dist.map((c, i) => (
            <li key={i}><span>{5 - i}</span><span className="bar"><span style={{ width: `${(c / list.length) * 100}%` }} /></span><span className="c">{c}</span></li>
          ))}
        </ul>
      </div>
      {demo && <p className="demo-note"><Icon name="help" />ביקורות לדוגמה, להמחשת האתר.</p>}
      <ul className="rev-list">
        {list.slice(0, shown).map(r => (
          <li key={r.id} className="rev">
            <div className="rev-head">
              <span className="avatar" aria-hidden="true">{r.author.slice(0, 1)}</span>
              <div><b>{r.author}</b><span>{r.authorCity} · {reviewDate(r.date)}</span></div>
              <Stars n={r.rating} />
            </div>
            <p>{r.body}</p>
            {showItem && (r.aboutRenter
              ? <span className="rev-tag">ביקורת כשוכר/ת</span>
              : <Link className="rev-tag" href={`/item/${r.itemId}`}>{r.itemTitle}</Link>)}
          </li>
        ))}
      </ul>
      {shown < list.length && (
        <button type="button" className="btn-ghost" onClick={() => setShown(n => n + 6)}>הצגת עוד ביקורות ({list.length - shown})</button>
      )}
    </section>
  );
}
