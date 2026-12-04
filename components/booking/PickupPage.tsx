'use client';
// Pickup day (/bookings/[id]/pickup): from the first rental day on a paid booking, both
// sides add photos/videos of the item, then both confirm the handover.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { rangeLong, type BookingRow } from '@/lib/booking';
import { loadPickup, myBookings, watchBooking, type PickupState } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';
import { MediaCard } from './MediaCard';
import { PayCard } from './PayCard';
import { ConfirmBox } from './ConfirmBox';

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

export function PickupPage({ id }: { id: number }) {
  const s = useStore();
  const uid = s.user?.id;
  const [b, setB] = useState<BookingRow | null | undefined>(undefined);
  const [p, setP] = useState<PickupState | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [[row], state] = await Promise.all([myBookings(id), loadPickup(id)]);
      setB(row ?? null); setP(state); setErr('');
    } catch (e) { setErr(errorText(e, 'משהו השתבש')); setB(cur => (cur === undefined ? null : cur)); }
  }, [id]);

  useEffect(() => {
    if (!uid) return;
    load();
    const stop = watchBooking(id, { message: () => {}, booking: load });
    // the other side's photos: check every few seconds while the page is open
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 8000);
    return () => { stop(); clearInterval(t); };
  }, [uid, id, load]);

  if (!s.user) return (
    <main id="main" className="wrap bk-page"><div className="bk-empty">
      <span className="bk-empty-ic"><Icon name="lock" /></span><h1>יום האיסוף</h1>
      <p>התחברו כדי לצלם ולאשר את מצב הפריט.</p>
      <button type="button" className="btn-primary" onClick={() => s.open('auth', 'in')}>התחברות</button>
    </div></main>
  );
  if (b === undefined) return <main id="main" className="wrap bk-page"><div className="chat-shell sk" aria-busy="true" aria-label="טוען" /></main>;
  if (b === null) return (
    <main id="main" className="wrap bk-page"><div className="bk-empty">
      <span className="bk-empty-ic"><Icon name="help" /></span><h1>ההזמנה לא נמצאה</h1>
      <Link href="/account/bookings" className="btn-primary">להזמנות שלי</Link>
    </div></main>
  );
  return <PickupView b={b} p={p} uid={uid!} err={err} load={load} />;
}

/** The page itself, from data (demo: a preview with sample data, actions do nothing). */
export function PickupView({ b, p, uid, err, load, demo }: {
  b: BookingRow; p: PickupState | null; uid: string; err: string; load: () => void; demo?: boolean;
}) {
  const other = b.other_first_name || (b.role === 'owner' ? 'השוכר' : 'בעל הפריט');
  const back = <Link href={`/bookings/${b.id}`} className="link-btn">חזרה להזמנה ולצ&apos;אט</Link>;
  const wait = (title: string, text: string) => (
    <main id="main" className="wrap bk-page"><div className="bk-empty">
      <span className="bk-empty-ic"><Icon name="camera" /></span><h1>{title}</h1><p>{text}</p>{back}
    </div></main>
  );
  if (b.status === 'requested' || b.status === 'approved') return wait('עוד לא הגיע הזמן', 'שלב הצילום והאישור נפתח ביום האיסוף, אחרי תשלום דמי התפעול.');
  if (b.status === 'paid' && b.first_day.slice(0, 10) > today()) return wait('נתראה ביום האיסוף', `העמוד הזה ייפתח ב${rangeLong(b.first_day, b.first_day)}. באותו יום מצלמים את הפריט ושני הצדדים מאשרים את מצבו.`);
  if (!['paid', 'picked_up', 'completed'].includes(b.status)) return wait('ההזמנה לא פעילה', 'ההזמנה בוטלה או הסתיימה, אז אין כאן מה לצלם.');

  const open = b.status === 'paid';
  const mine = (p?.media ?? []).filter(m => m.uploader_id === uid);
  const theirs = (p?.media ?? []).filter(m => m.uploader_id !== uid);
  const myOk = b.role === 'owner' ? p?.ownerOk : p?.renterOk;
  const theirOk = b.role === 'owner' ? p?.renterOk : p?.ownerOk;
  const handed = !open;

  return (
    <main id="main" className="wrap pk-page">
      <nav className="crumbs" aria-label="מיקום בעמוד">
        <Link href="/account/bookings">ההזמנות שלי</Link><Icon name="chev-l" />
        <Link href={`/bookings/${b.id}`}>{b.item_title}</Link><Icon name="chev-l" /><span aria-current="page">יום האיסוף</span>
      </nav>
      <div className="pk-head">
        <h1>{handed ? 'הפריט נמסר' : 'יום האיסוף: מצלמים ומאשרים'}</h1>
        <p>{b.item_title} · {rangeLong(b.first_day, b.last_day)}</p>
      </div>
      <ol className="pk-steps" aria-label="השלבים">
        <li className={mine.length ? 'done' : ''}>{mine.length ? <Icon name="check" /> : <Icon name="camera" />}מצלמים את הפריט</li>
        <li className={myOk && theirOk ? 'done' : ''}>{myOk && theirOk ? <Icon name="check" /> : <Icon name="checks" />}שני הצדדים מאשרים</li>
        <li className={handed ? 'done' : ''}>{handed ? <Icon name="check" /> : <Icon name="key" />}מסירה ותשלום ל{b.role === 'owner' ? 'ך' : other}</li>
      </ol>
      {err && <p className="form-alert" role="alert"><Icon name="x" />{err}</p>}

      <div className="pk-grid">
        <MediaCard title="התמונות שלך" ok={!!myOk} media={mine} editable={open} bookingId={b.id} uid={uid} onChange={load} demo={demo}
          empty={open ? 'צלמו את הפריט מכל הצדדים, כולל פגמים קיימים אם יש. אפשר גם סרטון קצר.' : 'לא הועלו תמונות.'} />
        <MediaCard title={`התמונות של ${other}`} ok={!!theirOk} media={theirs} bookingId={b.id} uid={uid} onChange={load} demo={demo}
          empty={open ? `${other} עוד לא העלה תמונות. הן יופיעו כאן לבד.` : 'לא הועלו תמונות.'} />
      </div>

      {open && <ConfirmBox b={b} other={other} canConfirm={mine.length > 0} myOk={myOk ?? null} theirOk={theirOk ?? null} onDone={load} demo={demo} />}
      {handed && <PayCard b={b} other={other} p={p} onDone={load} back={back} demo={demo} />}
    </main>
  );
}
