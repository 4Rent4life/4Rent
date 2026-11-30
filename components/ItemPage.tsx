'use client';
// The page of one listing: photos, owner, reviews and the booking box.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CAT, UNIT_LABEL, type Item } from '@/lib/data';
import { kmText } from '@/lib/geo';
import { isFree, supabase } from '@/lib/items';
import { ils, priceUnits, split } from '@/lib/money';
import { isDemoItem, itemPhoto, itemPhotos } from '@/lib/photos';
import { itemReviews, ownerHref, ownerKey } from '@/lib/reviews';
import { useStore, type DateRange } from '@/lib/store';
import { DatePicker, rangeDays } from './DatePicker';
import { Gallery } from './Gallery';
import { Icon } from './Icon';
import { RequestDialog } from './RequestDialog';
import { Reviews } from './Reviews';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function ItemPage({ id }: { id: number }) {
  const s = useStore();
  const it = s.items.find(x => x.id === id);
  if (!it) return (
    <main id="main" className="wrap item-page"><div className="empty"><p><b>הפריט לא נמצא.</b> ייתכן שהמודעה הוסרה.</p><Link className="btn-ghost" href="/">לכל הפריטים</Link></div></main>
  );
  return <ItemView it={it} />;
}

function ItemView({ it }: { it: Item }) {
  const s = useStore();
  const [dates, setDates] = useState<DateRange>(s.dates);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [asking, setAsking] = useState(false);
  const c = CAT[it.categoryId];
  const demo = isDemoItem(it);
  const reviews = itemReviews(it);
  const others = s.items.filter(x => x.id !== it.id && ownerKey(x) === ownerKey(it));
  const fav = !!s.user && s.favs.has(it.id);
  const d = s.distTo(it);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    if (s.source === 'supabase') supabase()?.rpc('increment_item_views', { p_item_id: it.id }).then(() => {}, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it.id]);

  // is the item taken on the chosen dates?
  useEffect(() => {
    if (!dates.start) { setBusy(false); return; }
    const end = dates.end ?? dates.start;
    if (s.source !== 'supabase') { setBusy(!isFree(it, dates.start, end)); return; }
    let cancelled = false;
    supabase()!.rpc('item_busy_ranges', { p_item_id: it.id }).then(({ data }) => {
      if (cancelled || !data) return;
      const from = iso(dates.start!), to = iso(new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1));
      setBusy((data as { during: string }[]).some(r => { const [a, b] = r.during.slice(1, -1).split(','); return a < to && from < b; }));
    });
    return () => { cancelled = true; };
  }, [it, dates, s.source]);

  const days = rangeDays(dates);
  // fees come from the owner's price; renters see totals with their 7.5% already inside
  const f = split(it.ownerPrice * priceUnits(it.unit, days));
  // the card price is rounded up to whole shekels; the renter pays the exact (lower) amount
  const listed = it.price * priceUnits(it.unit, days);
  const saved = Math.round((listed - f.total) * 100) / 100;
  const basis = it.unit === 'day' && days > 1 ? `${ils(it.price)} × ${days} ימים` : `מחיר ההשכרה (${UNIT_LABEL[it.unit]})`;
  const shownErr = err || (busy ? 'הפריט תפוס בחלק מהתאריכים האלה. בחרו תאריכים אחרים.' : '');
  const send = () => {
    if (!dates.start) { setErr('בחרו תאריכי השכרה כדי לשלוח בקשה'); document.querySelector<HTMLElement>('.book .date-trigger')?.focus(); return; }
    if (busy) return;
    s.requireLogin(() => {
      if (demo) { s.toast('זה פריט לדוגמה בלבד, אי אפשר להזמין אותו. נסו פריט אמיתי מהאתר.'); return; }
      if (s.user && it.ownerId === s.user.id) { s.toast('זה פריט שלך. אפשר לראות בקשות עליו בהזמנות שלי.'); return; }
      setAsking(true);
    }, 'כדי לשלוח בקשת הזמנה צריך להתחבר קודם.');
  };

  return (
    <main id="main" className="wrap item-page">
      <nav className="crumbs" aria-label="מיקום בעמוד">
        <Link href="/" onClick={() => s.setCat('all')}>כל הפריטים</Link><Icon name="chev-l" />
        <Link href="/#items" onClick={() => s.setCat(it.categoryId)}>{c.label}</Link><Icon name="chev-l" />
        <span aria-current="page">{it.title}</span>
      </nav>

      <Gallery photos={itemPhotos(it, 1100)} thumbs={itemPhotos(it, 180)} videos={it.videos} alt={it.title}
        fallback={<div className={`gal-fallback ${c.media}`}><Icon name={c.icon} /></div>}
        overlay={
          <div className="gal-actions">
            <button type="button" className="pill-btn" onClick={() => s.open('share', it.id)}><Icon name="share" />שיתוף</button>
            <button type="button" className="pill-btn" aria-pressed={fav} onClick={() => s.toggleFav(it.id)}><Icon name="heart" />{fav ? 'נשמר' : 'שמירה'}</button>
          </div>
        } />

      <div className="item-grid">
        <div className="item-main">
          <h1 className="item-title">{it.title}</h1>
          <p className="item-sub">
            {it.rating !== null && <><Icon name="star" /><b>{it.rating.toFixed(1)}</b> <a href="#revTitle">({it.reviews} ביקורות)</a> · </>}
            <Icon name="pin" />{it.city}{d !== null && <> · {kmText(d)} {s.near ? `מ${s.region.slice(2)}` : 'ממך'}</>}
          </p>
          {demo && <p className="demo-note"><Icon name="help" />פריט לדוגמה בלבד, להמחשת האתר. התמונות להמחשה.</p>}
          {it.description && <p className="item-desc">{it.description}</p>}

          <Link href={ownerHref(it)} className="owner-card-lg">
            <span className="avatar" aria-hidden="true">{it.ownerAvatar
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={it.ownerAvatar} alt="" />
              : it.ownerFirstName.slice(0, 1)}</span>
            <div>
              <b>מושכר על ידי {it.ownerFirstName}</b>
              <span>
                {it.ownerVerified && <><Icon name="shield" />מאומת · </>}
                {it.ownerTrusted && <><Icon name="award" />משכיר אמין · </>}
                {it.fast && <><Icon name="clock" />עונה תוך שעה · </>}
                לפרופיל ולביקורות
              </span>
            </div>
            <Icon name="chev-l" className="go" />
          </Link>

          <section className="item-facts" aria-label="פרטי הפריט">
            <div><Icon name={c.icon} /><span>קטגוריה</span><b>{c.label}</b></div>
            <div><Icon name="cal" /><span>מחיר</span><b>{ils(it.price)} {UNIT_LABEL[it.unit]}</b></div>
            <div><Icon name="pin" /><span>איסוף</span><b>{it.city}</b></div>
            <div><Icon name="eye" /><span>צפיות</span><b>{it.views.toLocaleString('he-IL')}</b></div>
          </section>

          <section className="item-how" aria-label="איך זה עובד">
            <h2>איך משכירים את הפריט</h2>
            <ol>
              <li>בוחרים תאריכים ושולחים בקשה. לא משלמים כלום עדיין.</li>
              <li>{it.ownerFirstName} מאשר/ת שהפריט פנוי, בדרך כלל תוך כמה שעות.</li>
              <li>משלמים באתר את דמי התפעול, ומקבלים טלפון וכתובת איסוף.</li>
              <li>את היתרה משלמים ל{it.ownerFirstName} באיסוף.</li>
            </ol>
          </section>

          <Reviews list={reviews} title="ביקורות על הפריט" demo={demo} />

          {others.length > 0 && (
            <section className="item-more" aria-labelledby="moreTitle">
              <h2 id="moreTitle">עוד פריטים של {it.ownerFirstName}</h2>
              <ul>
                {others.map(o => (
                  <li key={o.id}><Link href={`/item/${o.id}`}>{itemPhoto(o, 200)
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={itemPhoto(o, 200)!} alt="" loading="lazy" />
                    : <span className={`ph ${CAT[o.categoryId].media}`}><Icon name={CAT[o.categoryId].icon} /></span>}
                    <span><b>{o.title}</b><small>{ils(o.price)} {UNIT_LABEL[o.unit]}</small></span></Link></li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="book" aria-label="הזמנה">
          <div className="book-card">
            <p className="book-price"><b>{ils(it.price)}</b> {UNIT_LABEL[it.unit]}</p>
            <div className="f">
              <span className="field-label" id="bDatesLbl">תאריכי השכרה</span>
              <DatePicker labelId="bDatesLbl" boxed describedBy="bDatesErr" value={dates} onChange={v => { setDates(v); setErr(''); }} />
              <p className="err" id="bDatesErr" role="alert">{shownErr}</p>
            </div>
            <div className="breakdown">
              <div><span>{basis}</span><span>{ils(listed)}</span></div>
              {saved > 0 && <div className="round"><span>עיגול לטובתך</span><span>−{ils(saved)}</span></div>}
              {saved > 0 && <div className="sum"><span>סך הכול לתשלום</span><span>{ils(f.total)}</span></div>}
              <div className="now"><span>דמי תפעול באתר, רק אחרי אישור</span><span>{ils(f.deposit)}</span></div>
              <div><span>משלמים ל{it.ownerFirstName} באיסוף</span><span>{ils(f.rest)}</span></div>
            </div>
            <button className="btn-primary wide" type="button" onClick={send}>שליחת בקשת הזמנה</button>
            <p className="m-note"><Icon name="shield" />לא תחויבו עד שבעל הפריט יאשר שהוא פנוי. אם אין תשובה תוך 24 שעות, הבקשה פגה. שם, טלפון וכתובת איסוף נחשפים אחרי התשלום.</p>
          </div>
        </aside>
      </div>

      <RequestDialog it={it} dates={dates} open={asking} onClose={() => setAsking(false)} />

      {/* phones: the booking box is far down, so keep a short bar at the bottom */}
      <div className="book-bar">
        <p><b>{ils(it.price)}</b> {UNIT_LABEL[it.unit]}{dates.start && <span>{ils(f.deposit)} עכשיו, השאר באיסוף</span>}</p>
        <button type="button" className="btn-primary sm" onClick={() => {
          const box = document.querySelector('.book');
          box?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
          if (dates.start) send();
        }}>{dates.start ? 'שליחת בקשה' : 'בחירת תאריכים'}</button>
      </div>
    </main>
  );
}
