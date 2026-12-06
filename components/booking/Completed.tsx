'use client';
// A finished rental: rate the other side (stressed: ratings are what build trust on the site),
// the photos from the start to compare, and "להזמין שוב" for the renter while the item is listed.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { type BookingRow } from '@/lib/booking';
import { supabase } from '@/lib/items';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { StartPhotos } from './StartPhotos';

/** After the return: rate each other once, then (renters) book the same item again. */
export function Completed({ b, other }: { b: BookingRow; other: string }) {
  const s = useStore();
  const [mine, setMine] = useState<{ rating: number; body: string } | null | undefined>(undefined);
  const [stars, setStars] = useState(0), [hover, setHover] = useState(0), [body, setBody] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [listed, setListed] = useState(false);   // the item is still on the site (not paused or removed)
  useEffect(() => {
    const c = supabase();
    if (!c || !s.user) { setMine(null); return; }
    c.from('reviews').select('rating, body').eq('booking_id', b.id).eq('reviewer_id', s.user.id).maybeSingle().then(({ data }) => setMine(data ?? null));
    if (b.role === 'renter') c.from('items').select('status').eq('id', b.item_id).maybeSingle().then(({ data }) => setListed(data?.status === 'active'));
  }, [b.id, b.item_id, b.role, s.user]);
  // from the "rate now" popup (#review-<id>): bring the stars into view
  useEffect(() => {
    if (mine !== null || location.hash !== `#review-${b.id}`) return;
    const box = document.getElementById(`review-${b.id}`);
    box?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    box?.querySelector<HTMLButtonElement>('.stars-input button')?.focus({ preventScroll: true });
  }, [mine, b.id]);
  const send = async () => {
    if (!stars) { setErr('בחרו דירוג מ-1 עד 5 כוכבים'); return; }
    setBusy(true); setErr('');
    const { error } = await supabase()!.from('reviews').insert({ booking_id: b.id, rating: stars, body: body.trim() });
    setBusy(false);
    if (error) { setErr(/duplicate|unique/i.test(error.message) ? 'כבר דירגת את ההשכרה הזו' : 'לא הצלחנו לשמור את הדירוג. נסו שוב.'); return; }
    setMine({ rating: stars, body: body.trim() });
    s.toast('תודה! הדירוג נשמר');
    s.refreshInbox();
  };
  // one tap: the item page picks the nearest free dates of the same length and opens the request
  const days = Math.round((Date.parse(b.last_day.slice(0, 10)) - Date.parse(b.first_day.slice(0, 10))) / 864e5) + 1;
  const again = b.role === 'renter' && listed && <Link href={`/item/${b.item_id}?again=${days}`} className={mine ? 'btn-primary sm' : 'btn-ghost sm'}><Icon name="cal" />להזמין שוב</Link>;
  const compare = s.user && (
    <details className="done-compare">
      <summary>התמונות מתחילת ההשכרה, להשוואה</summary>
      <StartPhotos bookingId={b.id} me={s.user.id} other={other} title="" />
    </details>
  );
  if (mine === undefined) return <div className="next-step ok" role="status"><p><Icon name="check" /><b>ההשכרה הסתיימה.</b></p></div>;
  if (mine) return (
    <div className="next-step ok" role="status">
      <p><Icon name="check" /><b>ההשכרה הסתיימה, תודה!</b> דירגת את {other} ב-{mine.rating} כוכבים.</p>
      {again && <div className="ns-actions">{again}</div>}
      {compare}
    </div>
  );
  const shown = hover || stars;
  return (
    <div className="next-step ask review-box" role="region" aria-label="דירוג ההשכרה" id={`review-${b.id}`}>
      <p><b>איך היה עם {other}?</b> הדירוג הוא מה שבונה אמון ב-4Rent: בזכותו {b.role === 'renter' ? 'שוכרים' : 'משכירים'} הבאים יודעים על מי לסמוך, והוא מופיע בפרופיל של {other}. מספיק לבחור כוכבים.</p>
      <div className="stars-input" role="radiogroup" aria-label="דירוג מ-1 עד 5" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} כוכבים`}
            className={n <= shown ? 'on' : ''} onMouseEnter={() => setHover(n)} onClick={() => { setStars(n); setErr(''); }}><Icon name="star" /></button>
        ))}
      </div>
      <label className="sr-only" htmlFor={`rv-${b.id}`}>כמה מילים (לא חובה)</label>
      <textarea id={`rv-${b.id}`} rows={2} maxLength={1000} placeholder={b.role === 'renter' ? 'מה היה טוב? הפריט היה במצב כמו בתמונות?' : 'השוכר היה בזמן? החזיר את הפריט במצב טוב?'} value={body} onChange={e => setBody(e.target.value)} />
      {err && <p className="err" role="alert">{err}</p>}
      <div className="ns-actions">
        <button type="button" className="btn-primary" disabled={busy} aria-busy={busy} onClick={send}>{busy ? 'שומרים…' : 'שליחת הדירוג'}</button>
        {again}
      </div>
      {compare}
    </div>
  );
}
