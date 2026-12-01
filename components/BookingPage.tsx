'use client';
// One booking: what's going on and what to do next (top), the chat (middle,
// WhatsApp style, live) and the details (side on desktop, folded on phones).
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  chatOpen, clock, dayLabel, isOpen, rangeLong, shekels, statusInfo, timeLeft,
  type BookingRow, type ChatMessage,
} from '@/lib/booking';
import { fmtPhone } from '@/lib/account';
import {
  bookingContact, loadMessages, markRead, myBookings, payBooking, paymentsMode, sendMessage, setBookingStatus, watchBooking,
  type Contact,
} from '@/lib/bookings-client';
import { UNIT_LABEL } from '@/lib/data';
import { supabase } from '@/lib/items';
import { profileHref } from '@/lib/reviews';
import { useStore } from '@/lib/store';
import { Avatar, StatusPill, coverOf } from './BookingsPage';
import { ConfirmDialog, type Confirm } from './ConfirmDialog';
import { Icon } from './Icon';
import { Modal } from './Modal';

type Line =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'event'; key: string; text: string; tone?: 'ok' | 'bad' }
  | { kind: 'msg'; key: string; m: ChatMessage; mine: boolean };

let tempId = -1;

export function BookingPage({ id }: { id: number }) {
  const s = useStore();
  const uid = s.user?.id;
  const [b, setB] = useState<BookingRow | null | undefined>(undefined);   // undefined = loading, null = not found
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<Confirm | null>(null);
  const [paying, setPaying] = useState(false);
  const [info, setInfo] = useState(false);      // phones: the details sheet
  // details: open beside the chat on wide screens, folded above it on phones
  const [wide, setWide] = useState(true);
  useEffect(() => { setWide(matchMedia('(min-width: 901px)').matches); }, []);

  const loadBooking = useCallback(async () => {
    try { const [r] = await myBookings(id); setB(r ?? null); } catch { setB(null); }
  }, [id]);
  const loadChat = useCallback(async () => {
    try {
      const list = await loadMessages(id);
      setMsgs(cur => [...list, ...cur.filter(m => m.id < 0)]);   // keep messages still being sent
    } catch { /* the chat area shows what it has */ }
  }, [id]);

  useEffect(() => {
    if (!uid) return;
    loadBooking(); loadChat();
    const stop = watchBooking(id, {
      message: m => setMsgs(cur => (cur.some(x => x.id === m.id) ? cur : [...cur.filter(x => !(x.id < 0 && x.body === m.body && x.sender_id === m.sender_id)), m])),
      booking: loadBooking,
    });
    return stop;
  }, [uid, id, loadBooking, loadChat]);

  // reading: when the page is visible, and whenever something new arrives
  useEffect(() => {
    if (!b || !uid) return;
    const read = () => { if (document.visibilityState === 'visible') markRead(id).then(() => s.refreshInbox()); };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.id, b?.status, msgs.length, uid]);

  if (!s.user) return (
    <main id="main" className="wrap bk-page">
      <div className="bk-empty">
        <span className="bk-empty-ic"><Icon name="lock" /></span>
        <h1>הבקשה הזו שמורה לחשבון שלך</h1>
        <p>התחברו כדי לראות את פרטי ההזמנה ואת הצ&apos;אט.</p>
        <button type="button" className="btn-primary" onClick={() => s.open('auth', 'in')}>התחברות</button>
      </div>
    </main>
  );
  if (b === undefined) return <main id="main" className="wrap bk-page"><div className="chat-shell sk" aria-busy="true" aria-label="טוען את ההזמנה" /></main>;
  if (b === null) return (
    <main id="main" className="wrap bk-page">
      <div className="bk-empty">
        <span className="bk-empty-ic"><Icon name="help" /></span>
        <h1>ההזמנה לא נמצאה</h1>
        <p>ייתכן שהקישור שגוי, או שההזמנה שייכת לחשבון אחר.</p>
        <Link href="/account/bookings" className="btn-primary">להזמנות שלי</Link>
      </div>
    </main>
  );

  const other = b.other_first_name || (b.role === 'owner' ? 'השוכר' : 'בעל הפריט');
  const act = async (to: string, done: string) => {
    setBusy(true);
    try { await setBookingStatus(b.id, to); s.toast(done); await loadBooking(); s.refreshInbox(); }
    catch (e) { s.toast(e instanceof Error ? e.message : 'משהו השתבש. נסו שוב.'); }
    finally { setBusy(false); }
  };
  const ask = (c: Confirm) => { setInfo(false); setConfirming(c); };
  // cancelling: kept quiet and at the bottom, so nobody taps it by accident
  const cancelLink = isOpen(b.status) && (b.role === 'renter' || b.status !== 'requested') ? (
    <div className="bk-cancel">
      <button type="button" disabled={busy} onClick={() => ask(b.role === 'renter' ? {
        title: b.status === 'requested' ? 'לבטל את הבקשה?' : 'לבטל את ההזמנה?', danger: true, ok: 'כן, לבטל', cancel: 'לא, להשאיר',
        text: `נעדכן את ${other} שביטלת. ${b.status === 'requested' ? 'לא חויבת בכלום.' : 'אם כבר שילמת, ההחזר לפי מדיניות הביטול.'}`,
        run: () => act('cancelled_by_renter', 'ההזמנה בוטלה'),
      } : {
        title: 'לבטל הזמנה שכבר אישרת?', danger: true, ok: 'כן, לבטל', cancel: 'לא, להשאיר',
        text: `${other} סומך/ת על האישור שלך. ביטול אחרי אישור נרשם כ"נקודת אמינות": 2 ביטולים = השעיה ל-30 יום.`,
        run: () => act('cancelled_by_owner', 'ההזמנה בוטלה'),
      })}>ביטול {b.status === 'requested' ? 'הבקשה' : 'ההזמנה'}</button>
    </div>
  ) : null;

  return (
    <main id="main" className="wrap bk-page bk-one">
      <nav className="crumbs" aria-label="מיקום בעמוד">
        <Link href="/account/bookings">ההזמנות שלי</Link><Icon name="chev-l" /><span aria-current="page">{b.item_title}</span>
      </nav>
      <div className="bk-grid">
        <section className="chat-shell" aria-label={`ההזמנה עם ${other}`}>
          <header className="chat-head">
            <Link href="/account/bookings" className="icon-btn chat-back" aria-label="חזרה להזמנות שלי"><Icon name="chev-r" /></Link>
            <Link href={profileHref(b.other_id)} className="chat-who" aria-label={`הפרופיל של ${other}`}>
              <Avatar name={b.other_first_name} path={b.other_avatar_path} size={42} />
              <span className="chat-who-txt">
                <b>{other}</b>
                <span>{b.item_title}</span>
              </span>
            </Link>
            <StatusPill r={b} />
            <button type="button" className="chat-info" aria-haspopup="dialog" onClick={() => setInfo(true)}>
              <Icon name="doc" /><span>פרטים</span>
            </button>
          </header>

          <NextStep b={b} other={other} busy={busy} act={act} ask={ask} onPay={() => setPaying(true)} />
          <Chat b={b} msgs={msgs} setMsgs={setMsgs} other={other} me={uid!} />
        </section>

        <aside className="bk-side" aria-label="פרטי ההזמנה">
          <details className="bk-details" open={wide} key={String(wide)}>
            <summary>פרטי ההזמנה</summary>
            <Details b={b} other={other} />
          </details>
          {cancelLink}
        </aside>
      </div>
      {/* phones: the details slide up from the bottom and leave the chat the whole screen */}
      <Modal open={info} onClose={() => setInfo(false)} className="modal sheet" labelledBy="bkInfoTitle">
        <div className="modal-body sheet-body">
          <h2 id="bkInfoTitle" tabIndex={-1} data-autofocus>פרטי ההזמנה</h2>
          <Details b={b} other={other} />
          {cancelLink}
        </div>
      </Modal>
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
      <PayDialog b={b} other={other} open={paying} onClose={() => setPaying(false)} onPaid={() => { setPaying(false); loadBooking(); s.refreshInbox(); }} />
    </main>
  );
}

/** Paying the operating fees. Test mode: nothing is charged (see app/api/bookings/[id]/pay). */
function PayDialog({ b, other, open, onClose, onPaid }: { b: BookingRow; other: string; open: boolean; onClose: () => void; onPaid: () => void }) {
  const s = useStore();
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const mode = paymentsMode();
  const pay = async () => {
    setBusy(true); setErr('');
    try { await payBooking(b.id); s.toast('התשלום התקבל. פרטי האיסוף מחכים לך בעמוד ההזמנה'); onPaid(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'התשלום לא עבר. נסו שוב.'); }
    finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={() => { if (!busy) onClose(); }} className="modal modal-sm" labelledBy="payTitle">
      <div className="modal-body publish-form req">
        <h2 id="payTitle">תשלום דמי התפעול</h2>
        <dl className="req-facts">
          <div><dt>משלמים עכשיו באתר</dt><dd>{shekels(b.deposit_agorot)}</dd></div>
          <div className="sub"><dt>ל{other} באיסוף, ישירות</dt><dd>{shekels(b.pay_owner_agorot)}</dd></div>
          <div className="sub total"><dt>סך הכול להשכרה</dt><dd>{shekels(b.deposit_agorot + b.pay_owner_agorot)}</dd></div>
        </dl>
        <p className="hint-sm">אחרי התשלום מקבלים את השם המלא והטלפון של {other} ואת כתובת האיסוף. אם {other} יבטל, דמי התפעול יוחזרו במלואם.</p>
        {mode === 'test'
          ? <p className="pay-test"><Icon name="help" /><span><b>מצב בדיקה:</b> לא יחויב כסף אמיתי. באתר החי ייפתח כאן דף תשלום מאובטח (כרטיס אשראי, Bit, Apple Pay או Google Pay).</span></p>
          : <p className="pay-test"><Icon name="clock" /><span>התשלום באתר ייפתח בקרוב. בינתיים אפשר להמשיך לתאם בצ&apos;אט.</span></p>}
        <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
        <button type="button" className="btn-primary wide" disabled={busy || mode !== 'test'} aria-busy={busy} onClick={pay}>
          {busy ? 'מעבדים…' : mode === 'test' ? `אישור תשלום (בדיקה) ${shekels(b.deposit_agorot)}` : 'בקרוב'}
        </button>
      </div>
    </Modal>
  );
}

/** Name, phone and pickup address of the other side (after payment). */
function ContactCard({ b }: { b: BookingRow }) {
  const [c, setC] = useState<Contact | null | undefined>(undefined);
  useEffect(() => { bookingContact(b.id).then(setC); }, [b.id, b.status]);
  if (c === undefined) return <div className="contact-card sk" aria-busy="true" />;
  if (!c) return null;
  const phone = c.phone ? fmtPhone(c.phone) : '';
  const intl = c.phone ? c.phone.replace(/\D/g, '') : '';
  return (
    <div className="contact-card">
      <b>{b.role === 'renter' ? 'בעל הפריט' : 'השוכר'}: {c.first_name} {c.last_name}</b>
      {phone && (
        <span className="cc-row">
          <a href={`tel:+${intl}`} dir="ltr"><Icon name="phone" />{phone}</a>
          <a href={`https://wa.me/${intl}`} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" />וואטסאפ</a>
        </span>
      )}
      {c.pickup_address && <span className="cc-row"><Icon name="pin" />{c.pickup_address}{c.pickup_notes ? ` · ${c.pickup_notes}` : ''}</span>}
    </div>
  );
}

/** After the return: rate each other once, then (renters) book the same item again. */
function Completed({ b, other }: { b: BookingRow; other: string }) {
  const s = useStore();
  const [mine, setMine] = useState<{ rating: number; body: string } | null | undefined>(undefined);
  const [stars, setStars] = useState(0), [hover, setHover] = useState(0), [body, setBody] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => {
    const c = supabase();
    if (!c || !s.user) { setMine(null); return; }
    c.from('reviews').select('rating, body').eq('booking_id', b.id).eq('reviewer_id', s.user.id).maybeSingle().then(({ data }) => setMine(data ?? null));
  }, [b.id, s.user]);
  const send = async () => {
    if (!stars) { setErr('בחרו דירוג מ-1 עד 5 כוכבים'); return; }
    setBusy(true); setErr('');
    const { error } = await supabase()!.from('reviews').insert({ booking_id: b.id, rating: stars, body: body.trim() });
    setBusy(false);
    if (error) { setErr(/duplicate|unique/i.test(error.message) ? 'כבר דירגת את ההשכרה הזו' : 'לא הצלחנו לשמור את הדירוג. נסו שוב.'); return; }
    setMine({ rating: stars, body: body.trim() });
    s.toast('תודה! הדירוג נשמר');
  };
  const again = b.role === 'renter' && <Link href={`/item/${b.item_id}`} className="btn-ghost sm"><Icon name="cal" />להזמין שוב</Link>;
  if (mine === undefined) return <div className="next-step ok" role="status"><p><Icon name="check" /><b>ההשכרה הסתיימה.</b></p></div>;
  if (mine) return (
    <div className="next-step ok" role="status">
      <p><Icon name="check" /><b>ההשכרה הסתיימה, תודה!</b> דירגת את {other} ב-{mine.rating} כוכבים.</p>
      {again && <div className="ns-actions">{again}</div>}
    </div>
  );
  const shown = hover || stars;
  return (
    <div className="next-step ask review-box" role="region" aria-label="דירוג ההשכרה">
      <p><b>איך היה עם {other}?</b> הדירוג עוזר ל{b.role === 'renter' ? 'שוכרים' : 'משכירים'} הבאים ומופיע בפרופיל.</p>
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
    </div>
  );
}

/** The banner under the chat header: where things stand and the one thing to do now. */
export function NextStep({ b, other, busy, act, ask, onPay }: {
  b: BookingRow; other: string; busy: boolean;
  act: (to: string, done: string) => void; ask: (c: Confirm) => void; onPay?: () => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 60e3); return () => clearInterval(t); }, []);
  const dates = rangeLong(b.first_day, b.last_day);
  const left = timeLeft(b.expires_at);

  if (b.status === 'requested' && b.role === 'owner') return (
    <div className="next-step ask" role="region" aria-label="הבקשה מחכה לתשובה שלך">
      <p><b>{other} רוצה לשכור את הפריט ב{dates}.</b> הוא פנוי?{left && <span className="ns-left"><Icon name="clock" />{left} לענות</span>}</p>
      <div className="ns-actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => act('approved', `אישרת! ${other} קיבל/ה הודעה, והצ'אט פתוח`)}><Icon name="check" />כן, פנוי. מאשר/ת</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => ask({
          title: 'הפריט לא פנוי בתאריכים האלה?', danger: true, ok: 'כן, לדחות',
          text: `נשלח ל${other} הודעה שהפריט לא פנוי. לא תהיה לזה השפעה על הדירוג שלך.`, run: () => act('declined', 'הבקשה נדחתה'),
        })}>לא פנוי</button>
      </div>
    </div>
  );
  if (b.status === 'requested') return (
    <div className="next-step wait" role="status">
      <Icon name="clock" /><p><b>מחכים לאישור של {other}.</b> שלחנו לו/ה מייל. {left ? `נשאר ${left.replace('עוד ', '')} לענות.` : ''} לא תחויבו עד שיאשר/תאשר.</p>
    </div>
  );
  if (b.status === 'approved' && b.role === 'renter') return (
    <div className="next-step ask" role="region" aria-label="תשלום דמי התפעול">
      <p><b>{other} אישר שהפריט פנוי בשבילך.</b> כדי לסגור את ההזמנה משלמים עכשיו את דמי התפעול, ואז מקבלים את הטלפון וכתובת האיסוף.</p>
      <div className="ns-actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={onPay}><Icon name="lock" />תשלום דמי התפעול {shekels(b.deposit_agorot)}</button>
      </div>
    </div>
  );
  if (b.status === 'approved') return (
    <div className="next-step ok" role="status">
      <Icon name="check" /><p><b>אישרת את ההזמנה.</b> מחכים ש{other} ישלם את דמי התפעול. אחרי התשלום תקבלו כאן את פרטי הקשר. בינתיים אפשר לתאם בצ&apos;אט.</p>
    </div>
  );
  if (b.status === 'paid') {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    const pickupDay = b.first_day.slice(0, 10) <= today;
    return (
      <div className={`next-step ${pickupDay ? 'ask' : 'ok'}`} role="region" aria-label="ההזמנה סגורה">
        {pickupDay ? (
          <>
            <p><b>היום יום האיסוף.</b> לפני המסירה מצלמים את הפריט, ושני הצדדים מאשרים שהוא במצב טוב. אחר כך מעבירים את התשלום.</p>
            <div className="ns-actions"><Link href={`/bookings/${b.id}/pickup`} className="btn-primary"><Icon name="camera" />צילום ואישור מצב הפריט</Link></div>
          </>
        ) : (
          <p><Icon name="check" /><b>ההזמנה סגורה, דמי התפעול שולמו.</b> האיסוף: {new Date(`${b.first_day.slice(0, 10)}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}. באותו יום ייפתח כאן שלב קצר של צילום ואישור מצב הפריט.</p>
        )}
        <ContactCard b={b} />
      </div>
    );
  }
  if (b.status === 'picked_up') return (
    <div className="next-step ok" role="region" aria-label="הפריט נמסר">
      <p><Icon name="check" /><b>הפריט נמסר, ושני הצדדים אישרו את מצבו.</b> {b.role === 'renter' ? `את ${shekels(b.pay_owner_agorot)} מעבירים ישירות ל${other}.` : `${other} מעביר לך ${shekels(b.pay_owner_agorot)} ישירות.`} <Link href={`/bookings/${b.id}/pickup`} className="link-btn">לתמונות מהמסירה</Link></p>
      <ContactCard b={b} />
      {b.role === 'owner' && (
        <div className="ns-actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => ask({
            title: 'הפריט חזר אליך?', ok: 'כן, הפריט חזר', cancel: 'עוד לא',
            text: `נסמן שההשכרה הסתיימה, ותוכלו לדרג אחד את השני. אם יש בעיה במצב הפריט, כדאי לכתוב ל${other} בצ'אט לפני.`,
            run: () => act('completed', 'ההשכרה הסתיימה. עכשיו אפשר לדרג'),
          })}><Icon name="check" />הפריט חזר אליי</button>
        </div>
      )}
    </div>
  );
  if (b.status === 'completed') return <Completed b={b} other={other} />;
  const st = statusInfo(b.status, b.role);
  const why = b.status === 'declined' ? `${other} לא יכול/ה בתאריכים האלה. לא חויבת בכלום.`
    : b.status === 'expired' ? 'לא התקבלה תשובה תוך 24 שעות, אז הבקשה פגה. לא חויבת בכלום.' : 'ההזמנה בוטלה.';
  return (
    <div className={`next-step ${st.tone === 'done' ? 'ok' : 'closed'}`} role="status">
      <Icon name={st.icon} /><p><b>{st.label}.</b> {why}</p>
      {b.role === 'renter' && st.tone === 'bad' && <Link href="/#items" className="btn-ghost sm">לחיפוש פריט אחר</Link>}
    </div>
  );
}

export function Chat({ b, msgs, setMsgs, other, me }: {
  b: BookingRow; msgs: ChatMessage[]; other: string; me: string;
  setMsgs: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
}) {
  const s = useStore();
  const list = useRef<HTMLOListElement>(null);
  const [text, setText] = useState('');
  const [below, setBelow] = useState(0);        // new messages arrived while scrolled up
  const open = chatOpen(b.status);
  const otherRead = b.other_read_at ? Date.parse(b.other_read_at) : 0;

  // the timeline: request, decisions and messages, with day separators
  const lines = useMemo<Line[]>(() => {
    const ev: { at: string; line: Line }[] = [];
    const renterIsMe = b.role === 'renter';
    ev.push({ at: b.created_at, line: { kind: 'event', key: 'req', text: renterIsMe ? `שלחת בקשה ל${rangeLong(b.first_day, b.last_day)}` : `${other} ביקש/ה לשכור ל${rangeLong(b.first_day, b.last_day)}` } });
    if (b.request_message) ev.push({ at: b.created_at, line: { kind: 'msg', key: 'req-msg', mine: renterIsMe, m: { id: 0, booking_id: b.id, sender_id: renterIsMe ? me : b.other_id, body: b.request_message, created_at: b.created_at } } });
    if (b.responded_at) ev.push({ at: b.responded_at, line: { kind: 'event', key: 'resp', tone: b.status === 'declined' ? 'bad' : 'ok', text: b.status === 'declined' ? 'הבקשה לא אושרה' : `הבקשה אושרה. הצ'אט פתוח` } });
    if (b.cancelled_at) ev.push({ at: b.cancelled_at, line: { kind: 'event', key: 'cancel', tone: 'bad', text: statusInfo(b.status, b.role).label } });
    if (b.status === 'expired') ev.push({ at: b.expires_at ?? b.created_at, line: { kind: 'event', key: 'exp', tone: 'bad', text: 'הבקשה פגה בלי תשובה' } });
    for (const m of msgs) ev.push({ at: m.created_at, line: { kind: 'msg', key: `m${m.id}`, m, mine: m.sender_id === me } });
    ev.sort((x, y) => x.at.localeCompare(y.at));
    const out: Line[] = [];
    let day = '';
    for (const e of ev) {
      const d = new Date(e.at).toDateString();
      if (d !== day) { day = d; out.push({ kind: 'day', key: `d${d}`, label: dayLabel(e.at) }); }
      out.push(e.line);
    }
    return out;
  }, [b, msgs, me, other]);

  // stick to the bottom unless the reader scrolled up
  const nearBottom = () => { const el = list.current; return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120; };
  const toBottom = (smooth = false) => {
    const el = list.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
    setBelow(0);
  };
  const count = useRef(0);
  useLayoutEffect(() => {
    const added = lines.length - count.current;
    const first = count.current === 0;
    count.current = lines.length;
    if (first) { toBottom(); return; }
    if (added > 0) {
      const last = lines[lines.length - 1];
      if (nearBottom() || (last.kind === 'msg' && last.mine)) toBottom(true); else setBelow(n => n + added);
    }
  }, [lines]);

  // when the chat area changes size (the banner above it loads its contact card, the
  // phone keyboard opens), stay at the latest message if that's where the reader was
  useEffect(() => {
    const el = list.current;
    if (!el || !('ResizeObserver' in window)) return;
    let atEnd = true;
    const track = () => { atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40; };
    el.addEventListener('scroll', track, { passive: true });
    const ro = new ResizeObserver(() => { if (atEnd) el.scrollTo({ top: el.scrollHeight, behavior: 'auto' }); });
    ro.observe(el);
    return () => { el.removeEventListener('scroll', track); ro.disconnect(); };
  }, []);

  const send = async (body: string, retryOf?: number) => {
    const t = body.trim();
    if (!t) return;
    const temp: ChatMessage = { id: retryOf ?? tempId--, booking_id: b.id, sender_id: me, body: t, created_at: new Date().toISOString(), pending: true };
    setMsgs(cur => [...cur.filter(m => m.id !== temp.id), temp]);
    if (!retryOf) setText('');
    try {
      const saved = await sendMessage(b.id, t);
      setMsgs(cur => [...cur.filter(m => m.id !== temp.id && m.id !== saved.id), saved]);
    } catch (e) {
      setMsgs(cur => cur.map(m => (m.id === temp.id ? { ...m, pending: false, failed: true } : m)));
      s.toast(e instanceof Error ? e.message : 'ההודעה לא נשלחה');
    }
  };

  const coarse = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const ta = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {   // grow with the text, up to 5 lines
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  return (
    <div className="chat">
      <ol className="chat-log" ref={list} role="log" aria-live="polite" aria-relevant="additions" aria-label={`ההודעות עם ${other}`}
        onScroll={() => { if (nearBottom()) setBelow(0); }} tabIndex={0}>
        {lines.map(l => {
          if (l.kind === 'day') return <li key={l.key} className="chat-day"><span>{l.label}</span></li>;
          if (l.kind === 'event') return <li key={l.key} className={`chat-event ${l.tone ?? ''}`}><span>{l.text}</span></li>;
          const { m, mine } = l;
          const read = mine && m.id > 0 && otherRead >= Date.parse(m.created_at);
          return (
            <li key={l.key} className={`bubble ${mine ? 'mine' : 'theirs'}${m.failed ? ' failed' : ''}`}>
              <span className="sr-only">{mine ? 'את/ה' : other}, {clock(m.created_at)}: </span>
              <p dir="auto">{m.body}</p>
              <span className="bubble-meta" aria-hidden="true">
                {clock(m.created_at)}
                {mine && (m.pending ? <Icon name="clock" className="tick" /> : m.failed ? null
                  : <Icon name={read ? 'checks' : 'check'} className={`tick${read ? ' read' : ''}`} />)}
              </span>
              {mine && !m.pending && !m.failed && <span className="sr-only">{read ? `, ${other} קרא/ה` : ', נשלחה'}</span>}
              {m.failed && <button type="button" className="bubble-retry" onClick={() => send(m.body, m.id)}><Icon name="x" />לא נשלחה. לנסות שוב</button>}
            </li>
          );
        })}
      </ol>
      {below > 0 && <button type="button" className="chat-below" onClick={() => toBottom(true)}><Icon name="chev-l" className="down" />{below === 1 ? 'הודעה חדשה' : `${below} חדשות`}</button>}

      {open ? (
        <form className="composer" onSubmit={e => { e.preventDefault(); send(text); }}>
          <label htmlFor="chatText" className="sr-only">הודעה ל{other}</label>
          <textarea id="chatText" ref={ta} rows={1} dir="auto" maxLength={2000} value={text} placeholder={`הודעה ל${other}…`}
            aria-describedby={b.status === 'approved' ? 'chatHint' : undefined}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !coarse && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
          <button type="submit" className="send-btn" aria-label="שליחה" disabled={!text.trim()}><Icon name="send" /></button>
          {b.status === 'approved' && <p className="composer-hint" id="chatHint"><Icon name="lock" />טלפונים ומיילים מוסתרים עד התשלום, כדי לשמור על שניכם.</p>}
        </form>
      ) : (
        <p className="composer closed">
          <Icon name={b.status === 'requested' ? 'lock' : 'x'} />
          {b.status === 'requested'
            ? (b.role === 'owner' ? `הצ'אט עם ${other} ייפתח ברגע שתאשר/י את הבקשה.` : `הצ'אט ייפתח ברגע ש${other} יאשר/תאשר את הבקשה.`)
            : 'השיחה סגורה כי ההזמנה כבר לא פעילה.'}
        </p>
      )}
    </div>
  );
}

export function Details({ b, other }: { b: BookingRow; other: string }) {
  const photo = coverOf(b, 320);
  const steps = [
    { label: 'נשלחה בקשה', done: true },
    { label: 'בעל הפריט אישר', done: !!b.responded_at && b.status !== 'declined' },
    { label: 'תשלום דמי התפעול', done: !!b.paid_at, soon: !b.paid_at && paymentsMode() === 'off' },
    { label: 'איסוף: צילום ואישור מצב הפריט', done: !!b.picked_up_at },
    { label: 'החזרה', done: !!b.completed_at },
  ];
  const closed = !isOpen(b.status) && b.status !== 'completed';
  return (
    <div className="bk-det">
      <Link href={`/item/${b.item_id}`} className="bk-det-item">
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" />
          : <span className="req-ph"><Icon name="key" /></span>}
        <span><b>{b.item_title}</b><small>{b.item_city} · לדף הפריט</small></span>
      </Link>
      <dl className="req-facts">
        <div><dt><Icon name="cal" />תאריכים</dt><dd>{rangeLong(b.first_day, b.last_day)}</dd></div>
        <div><dt>{b.role === 'owner' ? 'שוכר/ת' : 'בעל/ת הפריט'}</dt><dd>{other}</dd></div>
        <div><dt>{b.role === 'renter' ? 'מחיר ההשכרה' : 'המחיר שקבעת'}</dt><dd>{shekels(b.role === 'renter' ? b.deposit_agorot + b.pay_owner_agorot : b.price_agorot)} <small>({b.units} × {UNIT_LABEL[b.price_unit].replace(/^ל/, '')})</small></dd></div>
        {b.role === 'renter' ? (<>
          <div className="sub"><dt>דמי תפעול באתר</dt><dd>{shekels(b.deposit_agorot)}</dd></div>
          <div className="sub"><dt>ל{other} באיסוף</dt><dd>{shekels(b.pay_owner_agorot)}</dd></div>
        </>) : (<>
          <div className="sub"><dt>דמי תפעול (7.5%)</dt><dd>−{shekels(b.owner_fee_agorot)}</dd></div>
          <div className="sub total"><dt>תקבל/י באיסוף</dt><dd>{shekels(b.pay_owner_agorot)}</dd></div>
        </>)}
      </dl>
      {!closed && (
        <ol className="bk-steps" aria-label="שלבי ההזמנה">
          {steps.map(st => (
            <li key={st.label} className={st.done ? 'done' : ''}>
              <span className="dot" aria-hidden="true">{st.done && <Icon name="check" />}</span>
              {st.label}{st.soon && !st.done && <small> · בקרוב באתר</small>}
              <span className="sr-only">{st.done ? ' (הושלם)' : ''}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
