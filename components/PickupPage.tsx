'use client';
// Pickup day (/bookings/[id]/pickup). From the first rental day, on a paid booking:
// 1. each side photographs the item (photos / videos, kept privately for the two of them),
// 2. each side confirms the item is in good order and that the media shows it,
// 3. when both confirmed, the item counts as handed over and the rest of the price
//    is paid directly to the owner. Adding or removing media asks both to confirm again.
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { rangeLong, shekels, type BookingRow } from '@/lib/booking';
import {
  addPickupMedia, confirmPickup, loadPickup, myBookings, removePickupMedia, watchBooking,
  type PickupMedia, type PickupState,
} from '@/lib/bookings-client';
import { MEDIA_ACCEPT, checkMedia, ext, shrink } from '@/lib/media';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

const MAX_PER_SIDE = 15;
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
    } catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש'); setB(cur => (cur === undefined ? null : cur)); }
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
        <MediaCard title="התמונות שלך" ok={!!myOk} media={mine} editable={open} bookingId={b.id} uid={uid!} onChange={load}
          empty={open ? 'צלמו את הפריט מכל הצדדים, כולל פגמים קיימים אם יש. אפשר גם סרטון קצר.' : 'לא הועלו תמונות.'} />
        <MediaCard title={`התמונות של ${other}`} ok={!!theirOk} media={theirs} bookingId={b.id} uid={uid!} onChange={load}
          empty={open ? `${other} עוד לא העלה תמונות. הן יופיעו כאן לבד.` : 'לא הועלו תמונות.'} />
      </div>

      {open && <ConfirmBox b={b} other={other} canConfirm={mine.length > 0} myOk={myOk ?? null} theirOk={theirOk ?? null} onDone={load} />}
      {handed && (
        <section className="pk-card pk-pay" aria-labelledby="pkPay">
          <h2 id="pkPay">{b.role === 'renter' ? `התשלום ל${other}` : 'התשלום אליך'}</h2>
          <p className="amount">{shekels(b.pay_owner_agorot)}</p>
          <p className="pk-none">
            {b.role === 'renter'
              ? `שני הצדדים אישרו את מצב הפריט. את הסכום הזה מעבירים ישירות ל${other}: במזומן, ב-Bit, ב-PayBox או בהעברה בנקאית, מה שנוח לשניכם.`
              : `שני הצדדים אישרו את מצב הפריט. ${other} מעביר לך את הסכום הזה ישירות: במזומן, ב-Bit, ב-PayBox או בהעברה בנקאית.`}
            {' '}4Rent לא מחזיקה את הכסף הזה. התמונות נשמרות כאן לשניכם עד סוף ההשכרה.
          </p>
          {back}
        </section>
      )}
    </main>
  );
}

function MediaCard({ title, ok, media, editable, bookingId, uid, onChange, empty }: {
  title: string; ok: boolean; media: PickupMedia[]; editable?: boolean; bookingId: number; uid: string;
  onChange: () => void; empty: string;
}) {
  const s = useStore();
  const camera = useRef<HTMLInputElement>(null), gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr('');
    const list = [...files].slice(0, Math.max(0, MAX_PER_SIDE - media.length));
    if (list.length < files.length) setErr(`אפשר עד ${MAX_PER_SIDE} קבצים מכל צד`);
    let done = 0;
    for (const f of list) {
      const c = checkMedia(f);
      if ('error' in c) { setErr(c.error); continue; }
      setBusy(`מעלים ${done + 1} מתוך ${list.length}…`);
      try {
        const blob = c.kind === 'image' ? await shrink(f) : f;
        await addPickupMedia(bookingId, uid, blob, c.kind, c.kind === 'image' ? 'jpg' : ext(f));
        done++;
      } catch (e) { setErr(e instanceof Error ? e.message : 'ההעלאה נכשלה'); }
    }
    setBusy('');
    if (done) { s.toast(done === 1 ? 'הקובץ נשמר' : `${done} קבצים נשמרו`); onChange(); }
  };
  const drop = async (m: PickupMedia) => {
    setBusy('מסירים…');
    try { await removePickupMedia(m); onChange(); } catch (e) { setErr(e instanceof Error ? e.message : 'לא הצלחנו להסיר'); }
    finally { setBusy(''); }
  };
  return (
    <section className="pk-card" aria-label={title}>
      <h2>{title}<span className={`pk-ok${ok ? ' yes' : ''}`}>{ok ? <><Icon name="check" />אישר</> : 'עוד לא אישר'}</span></h2>
      {media.length ? (
        <ul className="pk-media">
          {media.map((m, i) => (
            <li key={m.id}>
              <a href={m.url} target="_blank" rel="noopener noreferrer" aria-label={`${m.media_type === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}, פתיחה בגודל מלא`}>
                {m.media_type === 'image'
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={m.url} alt="" loading="lazy" />
                  : <video src={m.url} muted playsInline preload="metadata" />}
              </a>
              {m.media_type === 'video' && <span className="media-kind">סרטון</span>}
              {editable && <button type="button" className="media-x" disabled={!!busy} aria-label={`הסרת ${m.media_type === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`} onClick={() => drop(m)}><Icon name="x" /></button>}
            </li>
          ))}
        </ul>
      ) : <p className="pk-none">{empty}</p>}
      {editable && (
        <>
          <div className="pk-add">
            <button type="button" className="btn-primary sm" disabled={!!busy} onClick={() => camera.current?.click()}><Icon name="camera" />צילום</button>
            <button type="button" className="btn-ghost sm" disabled={!!busy} onClick={() => gallery.current?.click()}><Icon name="plus" />מהגלריה</button>
          </div>
          {/* camera: opens the phone camera directly; gallery: photos and videos already taken */}
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
          <input ref={gallery} type="file" accept={MEDIA_ACCEPT} multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
          <p className="hint-sm" role="status">{busy || (media.length ? 'הוספה או הסרה של קובץ מבקשת משניכם לאשר שוב.' : '')}</p>
          <p className="err" role="alert">{err}</p>
        </>
      )}
    </section>
  );
}

function ConfirmBox({ b, other, canConfirm, myOk, theirOk, onDone }: {
  b: BookingRow; other: string; canConfirm: boolean; myOk: string | null; theirOk: string | null; onDone: () => void;
}) {
  const s = useStore();
  const [good, setGood] = useState(false), [shows, setShows] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { if (!myOk) { setGood(false); setShows(false); } }, [myOk]);
  if (myOk) return (
    <section className="pk-card pk-confirm" aria-live="polite">
      <h2>אישרת את מצב הפריט<span className="pk-ok yes"><Icon name="check" />אישרת</span></h2>
      <p className="pk-none">{theirOk ? 'שניכם אישרתם. מעדכנים…' : `מחכים לאישור של ${other}. ברגע שגם ${other} יאשר, המסירה תירשם ויופיע כאן סכום התשלום.`}</p>
    </section>
  );
  const confirm = async () => {
    setBusy(true); setErr('');
    try { await confirmPickup(b.id); s.toast(theirOk ? 'שניכם אישרתם. הפריט נמסר!' : 'האישור נשמר'); onDone(); s.refreshInbox(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'לא הצלחנו לשמור. נסו שוב.'); }
    finally { setBusy(false); }
  };
  const box = (on: boolean, set: (v: boolean) => void, text: string) => (
    <label className="remember">
      <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} disabled={!canConfirm} />
      <span className="remember-box" aria-hidden="true"><svg viewBox="0 0 24 24" style={{ width: 14, height: 14 }}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
      <span>{text}</span>
    </label>
  );
  return (
    <section className="pk-card pk-confirm" aria-labelledby="pkConf">
      <h2 id="pkConf">אישור מצב הפריט</h2>
      {!canConfirm && <p className="pk-none">קודם מעלים לפחות תמונה או סרטון אחד של הפריט.</p>}
      <div className="checks">
        {box(good, setGood, 'הפריט במצב טוב ותקין')}
        {box(shows, setShows, 'התמונות והסרטונים מציגים את הפריט כמו שהוא עכשיו')}
      </div>
      {theirOk && <p className="hint-sm">{other} כבר אישר. אחרי האישור שלך המסירה נרשמת.</p>}
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      <button type="button" className="btn-primary" disabled={!canConfirm || !good || !shows || busy} aria-busy={busy} onClick={confirm}>
        <Icon name="check" />{busy ? 'שומרים…' : 'אישור מצב הפריט'}
      </button>
    </section>
  );
}
