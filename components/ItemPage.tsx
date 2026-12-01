'use client';
// The page of one listing: photos, owner, reviews and the booking box.
import { scrollPageTo } from '@/lib/scroll';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CAT, UNIT_LABEL, type Item } from '@/lib/data';
import { kmText } from '@/lib/geo';
import { isFree, supabase } from '@/lib/items';
import { bookingPrice, ils, listPrice, renterPrice, split } from '@/lib/money';
import { isDemoItem, itemPhoto, itemPhotos } from '@/lib/photos';
import { itemReviews, ownerHref, ownerKey, type Review } from '@/lib/reviews';
import { useStore, type DateRange } from '@/lib/store';
import { DatePicker, rangeDays } from './DatePicker';
import { Gallery } from './Gallery';
import { Icon } from './Icon';
import { RequestDialog } from './RequestDialog';
import { Reviews } from './Reviews';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// categories people often rent together (until there are enough rentals to learn it from)
const ALSO: Record<string, string[]> = {
  camping: ['travel', 'sport', 'electronics'], ski: ['clothing', 'travel', 'camping'], photo: ['electronics', 'party', 'travel'],
  electronics: ['photo', 'party', 'music'], party: ['music', 'electronics', 'photo'], music: ['party', 'electronics'],
  kids: ['travel', 'camping'], travel: ['camping', 'kids', 'photo'], tools: ['sport', 'camping'], sport: ['camping', 'travel'], clothing: ['party', 'ski'],
};
const joinedText = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });
const answerText = (min: number | null | undefined, fast?: boolean) =>
  min === null || min === undefined ? (fast ? 'עונה תוך שעה' : '') : min <= 60 ? 'עונה תוך שעה' : min <= 240 ? 'עונה תוך כמה שעות' : 'עונה תוך יום';

export function ItemPage({ id }: { id: number }) {
  const s = useStore();
  const it = s.items.find(x => x.id === id);
  if (!it) return (
    <main id="main" className="wrap item-page"><div className="empty"><p><b>הפריט לא נמצא.</b> ייתכן שהמודעה הוסרה.</p><Link className="btn-ghost" href="/">לכל הפריטים</Link></div></main>
  );
  return <ItemView it={it} />;
}

/** A short horizontal row of other items (similar / rented together). */
function MiniRail({ id, title, list }: { id: string; title: string; list: Item[] }) {
  return (
    <section className="item-more mini-rail" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul>
        {list.map(o => (
          <li key={o.id}><Link href={`/item/${o.id}`}>{itemPhoto(o, 300)
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={itemPhoto(o, 300)!} alt="" loading="lazy" />
            : <span className={`ph ${CAT[o.categoryId].media}`}><Icon name={CAT[o.categoryId].icon} /></span>}
            <span><b>{o.title}</b><small>{ils(o.price)} {UNIT_LABEL[o.unit]} · {o.city}</small></span></Link></li>
        ))}
      </ul>
    </section>
  );
}

function ItemView({ it }: { it: Item }) {
  const s = useStore();
  const [dates, setDates] = useState<DateRange>(s.dates);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [asking, setAsking] = useState(false);
  const c = CAT[it.categoryId];
  const demo = isDemoItem(it);
  const [realReviews, setRealReviews] = useState<Review[] | null>(null);
  const reviews = demo ? itemReviews(it) : realReviews ?? [];
  const [busyDays, setBusyDays] = useState<Set<string>>(new Set());
  const bookRef = useRef<HTMLDivElement>(null);
  const [bookSeen, setBookSeen] = useState(false);
  const others = s.items.filter(x => x.id !== it.id && ownerKey(x) === ownerKey(it));
  const fav = !!s.user && s.favs.has(it.id);
  const d = s.distTo(it);

  useEffect(() => {
    scrollPageTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    if (s.source === 'supabase') supabase()?.rpc('increment_item_views', { p_item_id: it.id }).then(() => {}, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it.id]);

  // taken days, for the calendar (dates only, never who booked)
  useEffect(() => {
    const days = new Set<string>();
    if (s.source !== 'supabase') {
      if (it.busy) for (let i = it.busy[0]; i <= it.busy[1]; i++) { const d = new Date(); d.setDate(d.getDate() + i); days.add(iso(d)); }
      setBusyDays(days); return;
    }
    let cancelled = false;
    supabase()!.rpc('item_busy_ranges', { p_item_id: it.id }).then(({ data }) => {
      if (cancelled || !data) return;
      for (const r of data as { during: string }[]) {
        const [a, b] = r.during.slice(1, -1).split(',');
        for (let d = new Date(`${a}T12:00:00`); iso(d) < b; d.setDate(d.getDate() + 1)) days.add(iso(d));
      }
      setBusyDays(new Set(days));
    });
    return () => { cancelled = true; };
  }, [it, s.source]);

  // real reviews from renters (demo items keep their sample reviews)
  useEffect(() => {
    if (demo || s.source !== 'supabase') return;
    const c = supabase()!;
    c.from('reviews').select('id, rating, body, created_at, reviewer_id').eq('item_id', it.id).eq('reviewer_is_renter', true)
      .order('created_at', { ascending: false }).limit(50)
      .then(async ({ data }) => {
        const rows = (data ?? []) as { id: number; rating: number; body: string; created_at: string; reviewer_id: string }[];
        const ids = [...new Set(rows.map(r => r.reviewer_id))];
        const { data: ps } = ids.length ? await c.from('profiles').select('id, first_name, cities(name_he)').in('id', ids) : { data: [] };
        const who = new Map((ps ?? []).map(p => [p.id as string, p as unknown as { first_name: string | null; cities: { name_he: string } | null }]));
        setRealReviews(rows.map(r => ({ id: String(r.id), author: who.get(r.reviewer_id)?.first_name ?? 'שוכר/ת', authorCity: who.get(r.reviewer_id)?.cities?.name_he ?? '', rating: r.rating, body: r.body, date: r.created_at, itemId: it.id, itemTitle: it.title, aboutRenter: false })));
      });
  }, [it.id, demo, s.source]);

  // phones: hide the bottom price bar while the booking box itself is on screen
  useEffect(() => {
    const el = bookRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => setBookSeen(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const similar = useMemo(() => {
    const d = (x: Item) => s.distTo(x) ?? 0;
    return s.items.filter(x => x.id !== it.id && x.categoryId === it.categoryId && ownerKey(x) !== ownerKey(it))
      .sort((a, b) => d(a) - d(b) || Math.abs(a.price - it.price) - Math.abs(b.price - it.price)).slice(0, 8);
  }, [s, it]);
  const alsoRented = useMemo(() => {
    const cats = ALSO[it.categoryId] ?? [];
    const d = (x: Item) => s.distTo(x) ?? 0;
    return s.items.filter(x => x.id !== it.id && cats.includes(x.categoryId) && x.categoryId !== it.categoryId)
      .sort((a, b) => d(a) - d(b)).slice(0, 8);
  }, [s, it]);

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
  const f = split(bookingPrice(it, days));
  // cards show the price rounded up to whole shekels; here the exact amount the renter pays
  const weeks = it.unit === 'day' && it.ownerWeekPrice && days >= 7 ? Math.floor(days / 7) : 0;
  const basis = weeks
    ? `${weeks === 1 ? 'שבוע' : `${weeks} שבועות`}${days % 7 ? ` + ${days % 7 === 1 ? 'יום' : `${days % 7} ימים`}` : ''} (מחיר שבועי)`
    : it.unit === 'day' && days > 1 ? `${ils(renterPrice(it.ownerPrice))} × ${days} ימים` : `מחיר ההשכרה (${UNIT_LABEL[it.unit]})`;
  const ownerStats = [
    it.ownerRatingCount ? `${(it.ownerRating ?? 0).toFixed(1)} ★` : '',
    it.ownerRentals ? (it.ownerRentals === 1 ? 'השכרה אחת' : `${it.ownerRentals} השכרות`) : '',
    it.ownerJoined ? `באתר מ${joinedText(it.ownerJoined)}` : '',
    answerText(it.ownerResponseMin, it.fast),
  ].filter(Boolean);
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

          <Link href={ownerHref(it)} className="owner-card-lg">
            <span className="avatar" aria-hidden="true">{it.ownerAvatar
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={it.ownerAvatar} alt="" />
              : it.ownerFirstName.slice(0, 1)}</span>
            <div>
              <b>מושכר על ידי {it.ownerFirstName}</b>
              {ownerStats.length > 0 && <span className="owner-stats">{ownerStats.join(' · ')}</span>}
              <span>
                {it.ownerVerified && <><Icon name="shield" />מאומת · </>}
                {it.ownerTrusted && <><Icon name="award" />משכיר אמין · </>}
                לפרופיל ולביקורות
              </span>
            </div>
            <Icon name="chev-l" className="go" />
          </Link>

          <section className="item-facts" aria-label="פרטי הפריט">
            <div><Icon name={c.icon} /><span>קטגוריה</span><b>{c.label}</b></div>
            <div><Icon name="cal" /><span>מחיר</span><b>{ils(it.price)} {UNIT_LABEL[it.unit]}{it.ownerWeekPrice && it.unit === 'day' ? <small> · {ils(listPrice(it.ownerWeekPrice))} לשבוע</small> : null}</b></div>
            {it.deposit ? <div><Icon name="shield" /><span>פיקדון</span><b>{ils(it.deposit)}</b></div> : null}
            <div><Icon name="pin" /><span>איסוף</span><b>{it.city}</b></div>
            <div><Icon name="eye" /><span>צפיות</span><b>{it.views.toLocaleString('he-IL')}</b></div>
          </section>

          <details className="item-how">
            <summary><h2>איך משכירים את הפריט</h2><Icon name="chev-d" className="item-how-go" /></summary>
            <ol>
              <li>בוחרים תאריכים ושולחים בקשה. לא משלמים כלום עדיין.</li>
              <li>{it.ownerFirstName} מאשר/ת שהפריט פנוי, בדרך כלל תוך כמה שעות.</li>
              <li>משלמים באתר את דמי התפעול, ומקבלים טלפון וכתובת איסוף.</li>
              <li>את היתרה משלמים ל{it.ownerFirstName} באיסוף.</li>
            </ol>
          </details>

          <Reviews list={reviews} title="ביקורות על הפריט" demo={demo} />

          {similar.length > 0 && <MiniRail id="simTitle" title="פריטים דומים" list={similar} />}
          {alsoRented.length > 0 && <MiniRail id="alsoTitle" title={`שוכרים של ${c.label} לקחו גם`} list={alsoRented} />}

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
        </div>

        <aside className="book" aria-label="הזמנה">
          <div className="book-card" ref={bookRef}>
            <p className="book-price"><b>{ils(it.price)}</b> {UNIT_LABEL[it.unit]}</p>
            {it.ownerWeekPrice && it.unit === 'day' ? <p className="book-week">או {ils(listPrice(it.ownerWeekPrice))} לשבוע שלם</p> : null}
            <div className="f">
              <span className="field-label" id="bDatesLbl">תאריכי השכרה</span>
              <DatePicker labelId="bDatesLbl" boxed describedBy="bDatesErr" value={dates} onChange={v => { setDates(v); setErr(''); }}
                isBusy={busyDays.size ? d => busyDays.has(iso(d)) : undefined} />
              <p className="err" id="bDatesErr" role="alert">{shownErr}</p>
            </div>
            {!dates.start ? <p className="bd-empty"><Icon name="cal" />בחרו תאריכים כדי לראות את המחיר הסופי</p> : <div className="breakdown">
              <div><span>{basis}</span><span>{ils(f.total)}</span></div>
              <div><span>דמי תפעול<span aria-hidden="true">*</span></span><span>{ils(f.deposit)}</span></div>
              <div><span>תשלום ל{it.ownerFirstName} באיסוף</span><span>{ils(f.rest)}</span></div>
              <p className="bd-note"><span aria-hidden="true">* </span>דמי התפעול משולמים רק לאחר אישור זמינות מ{it.ownerFirstName} ושריון התאריכים</p>
              {it.deposit ? <p className="bd-note bd-deposit"><Icon name="shield" />{it.ownerFirstName} מבקש/ת פיקדון של {ils(it.deposit)}, שמשולם לו/ה באיסוף וחוזר אליך כשהפריט מוחזר.</p> : null}
            </div>}
            <button className="btn-primary wide" type="button" onClick={send}>שליחת בקשת הזמנה</button>
            <p className="m-note"><Icon name="shield" />לא תחויבו עד שבעל הפריט יאשר שהוא פנוי. אם אין תשובה תוך 24 שעות, הבקשה פגה. שם, טלפון וכתובת איסוף נחשפים אחרי התשלום.</p>
          </div>
        </aside>
      </div>

      <RequestDialog it={it} dates={dates} open={asking} onClose={() => setAsking(false)} />

      {/* phones: the booking box is far down, so keep a short bar at the bottom */}
      <div className={`book-bar${bookSeen ? ' is-hidden' : ''}`} aria-hidden={bookSeen || undefined}>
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
