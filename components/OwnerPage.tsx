'use client';
// A person's public profile: first name, city, badges, their listings and every
// review about them (as an owner and as a renter).
import Link from 'next/link';
import { useEffect } from 'react';
import { isDemoItem } from '@/lib/photos';
import { ownerKey, personReviews } from '@/lib/reviews';
import { useStore } from '@/lib/store';
import { Card } from './Card';
import { Icon } from './Icon';
import { Reviews } from './Reviews';

export function OwnerPage({ ownerKey: key }: { ownerKey: string }) {
  const s = useStore();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [key]);
  const mine = s.items.filter(it => ownerKey(it) === key);
  if (!mine.length) return (
    <main id="main" className="wrap item-page"><div className="empty"><p><b>הפרופיל לא נמצא.</b></p><Link className="btn-ghost" href="/">לכל הפריטים</Link></div></main>
  );
  const o = mine[0];
  const reviews = personReviews(key, s.items);
  const rentals = mine.reduce((a, it) => a + it.reviews, 0);
  const since = new Date(Math.min(...mine.map(it => Date.parse(it.createdAt))) - 400 * 864e5);
  return (
    <main id="main" className="wrap item-page owner-page">
      <nav className="crumbs" aria-label="מיקום בעמוד">
        <Link href="/">כל הפריטים</Link><Icon name="chev-l" /><span aria-current="page">הפרופיל של {o.ownerFirstName}</span>
      </nav>
      <div className="owner-grid">
        <aside className="owner-side">
          <div className="owner-id">
            <span className="avatar avatar-xl" aria-hidden="true">{o.ownerAvatar
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={o.ownerAvatar} alt="" />
              : o.ownerFirstName.slice(0, 1)}</span>
            <h1>{o.ownerFirstName}</h1>
            <p><Icon name="pin" />{o.city}</p>
            <dl className="owner-stats">
              <div><dt>ביקורות</dt><dd>{reviews.length}</dd></div>
              <div><dt>דירוג</dt><dd>{(reviews.reduce((a, r) => a + r.rating, 0) / Math.max(reviews.length, 1)).toFixed(1)}<Icon name="star" /></dd></div>
              <div><dt>השכרות</dt><dd>{rentals}</dd></div>
            </dl>
          </div>
          <ul className="owner-badges">
            {o.ownerVerified && <li><Icon name="shield" /><div><b>זהות מאומתת</b><span>טלפון ותעודה מזהה נבדקו</span></div></li>}
            {o.ownerTrusted && <li><Icon name="award" /><div><b>משכיר אמין</b><span>20+ השכרות עם דירוג גבוה</span></div></li>}
            {mine.some(it => it.fast) && <li><Icon name="clock" /><div><b>עונה מהר</b><span>בדרך כלל תוך שעה</span></div></li>}
            <li><Icon name="cal" /><div><b>ב-4Rent מאז</b><span>{since.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</span></div></li>
          </ul>
          <p className="owner-private"><Icon name="lock" />שם המשפחה והטלפון נחשפים רק אחרי תשלום על הזמנה.</p>
        </aside>
        <div className="owner-main">
          <section aria-labelledby="ownItems">
            <h2 id="ownItems">הפריטים של {o.ownerFirstName} ({mine.length})</h2>
            <ul className="owner-items">{mine.map(it => <Card key={it.id} it={it} />)}</ul>
          </section>
          <Reviews list={reviews} title={`ביקורות על ${o.ownerFirstName}`} showItem demo={mine.some(isDemoItem)} />
        </div>
      </div>
    </main>
  );
}
