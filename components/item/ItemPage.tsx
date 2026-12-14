'use client';
// The page of one listing (/item/[id]): photos, description, owner, reviews, related rows and
// the booking box. The pieces live next to it in components/item/.
import { scrollPageTo } from '@/lib/scroll';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { CAT, type Item } from '@/lib/data';
import { supabase } from '@/lib/items';
import { isDemoItem, itemPhotos } from '@/lib/photos';
import { goesWith, similarTo } from '@/lib/related';
import { ownerKey } from '@/lib/reviews';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { ReportButton } from '@/components/report/ReportButton';
import { BookBar, BookingCard } from './BookingCard';
import { Gallery } from './Gallery';
import { MineCard } from './MineCard';
import { ItemCards, OwnerItems } from './ItemRails';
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
  // the owner's 4 most viewed other listings
  const others = s.items.filter(x => x.id !== it.id && ownerKey(x) === ownerKey(it)).sort((a, b) => b.views - a.views).slice(0, 4);
  const fav = !!s.user && s.favs.has(it.id);
  const mine = !!s.user && it.ownerId === s.user.id;   // my own item: nothing about booking

  // the booking box starts level with the top of the photo: measure how far the photo sits below the grid's top
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {   // before the first paint, so the box never jumps
    const g = grid.current, top = g?.querySelector<HTMLElement>('.item-top');
    if (!g || !top) return;
    const measure = () => {
      const photo = g.querySelector<HTMLElement>('.gallery');
      if (photo) g.style.setProperty('--photo-top', `${photo.getBoundingClientRect().top - g.getBoundingClientRect().top}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(top);
    return () => ro.disconnect();
  }, [it.id]);

  // open at the top (also when coming back from the owner's profile: no browser scroll restoring) and count the view
  useEffect(() => {
    const top = () => scrollPageTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    top();
    // the browser restores the old position a moment after "back": keep the top until the visitor scrolls
    let moved = false;
    const stop = () => { moved = true; };
    addEventListener('wheel', stop, { passive: true }); addEventListener('touchmove', stop, { passive: true }); addEventListener('keydown', stop);
    const timer = setInterval(() => { if (!moved) top(); }, 100);
    const end = setTimeout(() => clearInterval(timer), 1500);
    if (s.source === 'supabase') supabase()?.rpc('increment_item_views', { p_item_id: it.id }).then(() => {}, () => {});
    return () => {
      clearInterval(timer); clearTimeout(end);
      removeEventListener('wheel', stop); removeEventListener('touchmove', stop); removeEventListener('keydown', stop);
    };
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

      <div className="item-grid" ref={grid}>
        <div className="item-main">
          <div className="item-top">
            <h1 className="item-title">{it.title}</h1>
            <p className="item-sub">
              {it.rating !== null && <span className="item-rate"><Icon name="star" /><b>{it.rating.toFixed(1)}</b> <a href="#revTitle">({it.reviews} ביקורות)</a></span>}
              <span className="item-views"><Icon name="eye" />{it.views === 1 ? 'צפייה אחת' : `${it.views.toLocaleString('he-IL')} צפיות`}</span>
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
            {it.description && <section className="item-about" aria-labelledby="aboutTitle"><h2 id="aboutTitle">תיאור:</h2><p className="item-desc">{it.description}</p></section>}
            {!demo && <div className="rp-line"><ReportButton type="item" target={String(it.id)} label="דיווח על המודעה" subject="המודעה" /></div>}
          </div>
          <div className="item-rest">
            <OwnerCard it={it} />

            <Reviews list={reviews} title="ביקורות על הפריט" demo={demo} />

            {similar.length > 0 && <ItemCards id="simTitle" title="פריטים דומים" list={similar} />}
            {alsoRented.length > 0 && <ItemCards id="alsoTitle" title="שוכרים לקחו גם" list={alsoRented} />}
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
