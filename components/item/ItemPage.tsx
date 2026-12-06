'use client';
// The page of one listing (/item/[id]): photos, description, owner, facts, reviews, related
// rows and the booking box. The pieces live next to it in components/item/.
import { scrollPageTo } from '@/lib/scroll';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { CAT, UNIT_LABEL, type Item } from '@/lib/data';
import { kmText } from '@/lib/geo';
import { supabase } from '@/lib/items';
import { ils, listPrice } from '@/lib/money';
import { isDemoItem, itemPhotos } from '@/lib/photos';
import { goesWith, similarTo } from '@/lib/related';
import { ownerKey } from '@/lib/reviews';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { BookBar, BookingCard } from './BookingCard';
import { Gallery } from './Gallery';
import { MineCard } from './MineCard';
import { MiniRail, OwnerItems } from './ItemRails';
import { OwnerCard } from './OwnerCard';
import { RequestDialog } from './RequestDialog';
import { Reviews } from './Reviews';
import { useBookingRequest } from './useBookingRequest';
import { useItemReviews } from './useItemReviews';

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
  const b = useBookingRequest(it);
  const reviews = useItemReviews(it);
  const c = CAT[it.categoryId];
  const demo = isDemoItem(it);
  const others = s.items.filter(x => x.id !== it.id && ownerKey(x) === ownerKey(it));
  const fav = !!s.user && s.favs.has(it.id);
  const d = s.distTo(it);
  const mine = !!s.user && it.ownerId === s.user.id;   // my own item: nothing about booking

  // open at the top and count the view
  useEffect(() => {
    scrollPageTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    if (s.source === 'supabase') supabase()?.rpc('increment_item_views', { p_item_id: it.id }).then(() => {}, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it.id]);

  // related items: only what really goes together (lib/related.ts), never filler
  const similar = useMemo(() => similarTo(it, s.items.filter(x => ownerKey(x) !== ownerKey(it)), s.distTo), [s.items, s.distTo, it]);
  const alsoRented = useMemo(() => { const seen = new Set(similar.map(x => x.id)); return goesWith(it, s.items, s.distTo).filter(x => !seen.has(x.id)); }, [s.items, s.distTo, it, similar]);

  return (
    <main id="main" className="wrap item-page">
      <nav className="crumbs" aria-label="מיקום בעמוד">
        <Link href="/" onClick={() => s.setCat('all')}>כל הפריטים</Link><Icon name="chev-l" />
        <Link href="/#items" onClick={() => s.setCat(it.categoryId)}>{c.label}</Link><Icon name="chev-l" />
        <span aria-current="page">{it.title}</span>
      </nav>

      <div className="item-grid">
        <div className="item-main">
          <div className="item-top">
            <h1 className="item-title">{it.title}</h1>
            <p className="item-sub">
              {it.rating !== null && <><Icon name="star" /><b>{it.rating.toFixed(1)}</b> <a href="#revTitle">({it.reviews} ביקורות)</a> · </>}
              <Icon name="pin" />{it.city}{d !== null && <> · {kmText(d)} {s.near ? `מ${s.region.slice(2)}` : 'ממך'}</>}
            </p>
            <Gallery photos={itemPhotos(it, 1100)} thumbs={itemPhotos(it, 180)} videos={it.videos} alt={it.title}
              fallback={<div className={`gal-fallback ${c.media}`}><Icon name={c.icon} /></div>}
              overlay={
                <div className="gal-actions">
                  <button type="button" className="pill-btn" onClick={() => s.open('share', it.id)}><Icon name="share" />שיתוף</button>
                  <button type="button" className="pill-btn" aria-pressed={fav} onClick={() => s.toggleFav(it.id)}><Icon name="heart" />{fav ? 'נשמר' : 'שמירה'}</button>
                </div>
              } />
            {demo && <p className="demo-note"><Icon name="help" />פריט לדוגמה בלבד, להמחשת האתר. התמונות להמחשה.</p>}
          </div>
          <div className="item-rest">
            {it.description && <p className="item-desc">{it.description}</p>}

            <OwnerCard it={it} />

            <section className="item-facts" aria-label="פרטי הפריט">
              <div><Icon name={c.icon} /><span>קטגוריה</span><b>{c.label}</b></div>
              <div><Icon name="cal" /><span>מחיר</span><b>{ils(it.price)} {UNIT_LABEL[it.unit]}{it.ownerWeekPrice && it.unit === 'day' ? <small> · {ils(listPrice(it.ownerWeekPrice))} לשבוע</small> : null}</b></div>
              {it.deposit ? <div><Icon name="shield" /><span>פיקדון</span><b>{ils(it.deposit)}</b></div> : null}
              <div><Icon name="pin" /><span>איסוף</span><b>{it.city}</b></div>
              <div><Icon name="eye" /><span>צפיות</span><b>{it.views.toLocaleString('he-IL')}</b></div>
            </section>

            {!mine && <details className="item-how">
              <summary><h2>איך משכירים את הפריט</h2><Icon name="chev-d" className="item-how-go" /></summary>
              <ol>
                <li>בוחרים תאריכים ושולחים בקשה. לא משלמים כלום עדיין.</li>
                <li>{it.ownerFirstName} מאשר/ת שהפריט פנוי, בדרך כלל תוך כמה שעות.</li>
                <li>משלמים באתר את דמי השריון, ומקבלים טלפון וכתובת איסוף.</li>
                <li>את היתרה משלמים ל{it.ownerFirstName} באיסוף.</li>
              </ol>
            </details>}

            <Reviews list={reviews} title="ביקורות על הפריט" demo={demo} />

            {similar.length > 0 && <MiniRail id="simTitle" title="פריטים דומים" list={similar} />}
            {alsoRented.length > 0 && <MiniRail id="alsoTitle" title="שוכרים לקחו גם" list={alsoRented} />}
            {others.length > 0 && <OwnerItems owner={it.ownerFirstName} list={others} />}
          </div>
        </div>

        {mine ? <MineCard it={it} /> : <BookingCard it={it} b={b} />}
      </div>

      {!mine && <>
        <RequestDialog it={it} dates={b.dates} open={b.asking} again={b.again} rate={b.rate} onClose={b.closeRequest} />
        <BookBar it={it} b={b} />
      </>}
    </main>
  );
}
