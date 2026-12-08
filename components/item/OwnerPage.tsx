'use client';
// A person's public profile: first name, city, photo, badges, their listings and
// the reviews about them. The key is the account id (old links used first name +
// city). A person with no listings (a renter) still has a profile, read from
// public.profiles.
import { scrollPageTo } from '@/lib/scroll';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { badgeStatsOf, earnedBadges } from '@/lib/badges';
import { avatarUrl, supabase } from '@/lib/items';
import { isDemoItem } from '@/lib/photos';
import { isUserId, ownerKey, personReviews, sampleGivenRatings, type Review } from '@/lib/reviews';
import { loadGivenRatings, loadReviews } from '@/lib/reviews-db';
import { useStore } from '@/lib/store';
import { Card } from '@/components/listings/Card';
import { ReportButton } from '@/components/report/ReportButton';
import { Icon } from '@/components/ui/Icon';
import { Reviews } from './Reviews';

type Profile = { first: string; city: string | null; avatar?: string; since: string; trusted: boolean };

function useProfile(key: string) {
  const [p, setP] = useState<Profile | null | undefined>(undefined);   // undefined = loading, null = none
  useEffect(() => {
    const c = supabase();
    if (!isUserId(key) || !c) { setP(null); return; }
    let alive = true;
    c.from('profiles').select('first_name, avatar_path, created_at, is_trusted, cities(name_he)').eq('id', key).maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        if (!data) { setP(null); return; }
        const city = (data.cities as unknown as { name_he: string } | null)?.name_he ?? null;
        setP({ first: data.first_name ?? '', city, avatar: data.avatar_path ? avatarUrl(data.avatar_path) : undefined,
          since: data.created_at, trusted: !!data.is_trusted });
      }, () => { if (alive) setP(null); });
    return () => { alive = false; };
  }, [key]);
  return p;
}

/** The real reviews about one person (as an owner and as a renter). */
function usePersonReviews(userId: string | null): Review[] {
  const [list, setList] = useState<Review[]>([]);
  useEffect(() => { setList([]); if (userId) loadReviews({ aboutUser: userId }).then(setList, () => {}); }, [userId]);
  return list;
}

/** The average rating this person gives to others (null until they have given enough). */
function useGivenRatings(userId: string | null) {
  const [g, setG] = useState<{ n: number; avg: number } | null>(null);
  useEffect(() => { setG(null); if (userId) loadGivenRatings(userId).then(setG, () => {}); }, [userId]);
  return g;
}

export function OwnerPage({ ownerKey: key }: { ownerKey: string }) {
  const s = useStore();
  useEffect(() => { scrollPageTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [key]);
  // old links used first name + city
  const legacy = (it: { ownerFirstName: string; city: string }) => `${it.ownerFirstName}-${it.city}`.replace(/\s+/g, '_');
  const mine = s.items.filter(it => ownerKey(it) === key || (!isUserId(key) && legacy(it) === key));
  const prof = useProfile(mine[0]?.ownerId ?? key);
  const o = mine[0];
  const demo = mine.some(isDemoItem);
  // a hook: it must run before any early return below, or React crashes when the profile finishes loading
  const realGiven = useGivenRatings(demo ? null : (o?.ownerId ?? (isUserId(key) ? key : null)));
  const given = demo ? sampleGivenRatings(key) : realGiven;
  const realReviews = usePersonReviews(demo ? null : (o?.ownerId ?? (isUserId(key) ? key : null)));

  if (!o && prof === undefined) return (
    <main id="main" className="wrap item-page owner-page" aria-busy="true"><div className="owner-grid"><aside className="owner-side"><div className="owner-id"><span className="avatar avatar-xl sk" /><span className="sk sk-line" /></div></aside></div></main>
  );
  if (!o && !prof) return (
    <main id="main" className="wrap item-page"><div className="empty"><p><b>הפרופיל לא נמצא.</b></p><Link className="btn-ghost" href="/">לכל הפריטים</Link></div></main>
  );

  // the profile row is the freshest source (name, photo); the item list may be a minute behind
  const first = prof?.first || o!.ownerFirstName;
  const photo = prof ? prof.avatar : o!.ownerAvatar;
  const city = prof?.city ?? o?.city ?? null;
  const reviews = demo && o ? personReviews(ownerKey(o), s.items) : realReviews;
  const rentals = demo ? mine.reduce((a, it) => a + it.reviews, 0) : o?.ownerRentals ?? 0;
  // badges come from rentals made through the site (lib/badges.ts); demo owners have none
  const badges = o && !demo ? earnedBadges(badgeStatsOf(o)) : [];
  const since = prof ? new Date(prof.since) : new Date(Math.min(...mine.map(it => Date.parse(it.createdAt))) - 400 * 864e5);
  // publishing and booking both need a verified email, so every real account here is verified
  const verified = !demo || !!o?.ownerVerified;
  const trusted = prof ? prof.trusted : !!o?.ownerTrusted;
  const avg = reviews.length ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1) : '–';
  return (
    <main id="main" className="wrap item-page owner-page">
      <nav className="crumbs" aria-label="מיקום בעמוד">
        <Link href="/">כל הפריטים</Link><Icon name="chev-l" /><span aria-current="page">הפרופיל של {first}</span>
      </nav>
      <div className="owner-grid">
        <aside className="owner-side">
          <div className="owner-id">
            <span className="avatar avatar-xl" aria-hidden="true">{photo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={photo} alt="" />
              : first.slice(0, 1)}</span>
            <h1>{first}</h1>
            {city && <p><Icon name="pin" />{city}</p>}
            <dl className="owner-stats">
              <div><dt>ביקורות</dt><dd>{reviews.length}</dd></div>
              <div><dt>דירוג</dt><dd>{avg}{reviews.length > 0 && <Icon name="star" />}</dd></div>
              <div><dt>השכרות</dt><dd>{rentals}</dd></div>
            </dl>
          </div>
          <ul className="owner-badges">
            {verified && <li><Icon name="shield" /><div><b>חשבון מאומת</b><span>כתובת המייל אומתה</span></div></li>}
            {trusted && <li><Icon name="award" /><div><b>משכיר אמין</b><span>20+ השכרות עם דירוג גבוה</span></div></li>}
            {badges.map(b => <li key={b.id}><Icon name={b.icon} /><div><b>{b.label}</b><span>{b.hint}</span></div></li>)}
            {demo && mine.some(it => it.fast) && <li><Icon name="clock" /><div><b>בדרך כלל עונה תוך שעה</b><span>לפי הזמן שלוקח לו/ה לענות לבקשות</span></div></li>}
            {given && <li><Icon name="star" /><div><b>נותן/ת ציון ממוצע {given.avg.toFixed(1)}</b><span>לפי {given.n} דירוגים שנתן/ה{demo && ' (לדוגמה)'}</span></div></li>}
            <li><Icon name="cal" /><div><b>ב-4Rent מאז</b><span>{since.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</span></div></li>
          </ul>
          <p className="owner-private"><Icon name="lock" />שם המשפחה והטלפון נחשפים רק אחרי תשלום על הזמנה.</p>
          {!demo && (o?.ownerId ?? (isUserId(key) ? key : null)) && (
            <div className="rp-line"><ReportButton type="profile" target={(o?.ownerId ?? key)} label="דיווח על המשתמש" subject={first} /></div>
          )}
        </aside>
        <div className="owner-main">
          <section aria-labelledby="ownItems">
            <h2 id="ownItems">הפריטים של {first} ({mine.length})</h2>
            {mine.length
              ? <ul className="owner-items">{mine.map(it => <Card key={it.id} it={it} />)}</ul>
              : <p className="hint-sm">ל{first} אין כרגע פריטים להשכרה.</p>}
          </section>
          {reviews.length > 0
            ? <Reviews list={reviews} title={`ביקורות על ${first}`} showItem demo={demo} />
            : <section aria-labelledby="ownRev"><h2 id="ownRev">ביקורות על {first}</h2><p className="hint-sm">עוד אין ביקורות. ביקורות נכתבות אחרי השכרה שהסתיימה.</p></section>}
        </div>
      </div>
    </main>
  );
}
