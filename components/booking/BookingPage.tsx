'use client';
// One booking (/bookings/[id]): what is going on and what to do next (top), the chat
// (middle, WhatsApp style, live) and the details (side on desktop, a sheet on phones).
// This file loads the booking and keeps it live; the parts are in the sibling files.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { isOpen, type BookingRow, type ChatMessage } from '@/lib/booking';
import { loadMessages, markRead, myBookings, setBookingStatus, watchBooking } from '@/lib/bookings-client';
import { profileHref } from '@/lib/reviews';
import { useStore } from '@/lib/store';
import { Avatar, RoleTag, StatusPill } from './BookingBits';
import { ConfirmDialog, type Confirm } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { errorText } from '@/lib/errors';
import { Chat } from './Chat';
import { PayDialog } from './PayDialog';
import { NextStep } from './NextStep';
import { Details } from './BookingDetails';
import { renterLine } from '@/lib/badges';
import { useRenterRecords } from './useRenterRecords';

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
  const records = useRenterRecords(b ? [b] : []);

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

  // while the saved sign-in is still being read, show the loading shape, not "please sign in"
  if (!s.user && !s.authReady) return <main id="main" className="wrap bk-page"><div className="chat-shell sk" aria-busy="true" aria-label="טוען את ההזמנה" /></main>;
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
        <Link href="/account/bookings" className="btn-primary">להשכרות שלי</Link>
      </div>
    </main>
  );

  const other = b.other_first_name || (b.role === 'owner' ? 'השוכר' : 'בעל הפריט');
  const record = b.role === 'owner' ? renterLine(records.get(b.other_id)) : null;
  const act = async (to: string, done: string) => {
    setBusy(true);
    try { await setBookingStatus(b.id, to); s.toast(done); await loadBooking(); s.refreshInbox(); }
    catch (e) { s.toast(errorText(e), 'err'); }
    finally { setBusy(false); }
  };
  const ask = (c: Confirm) => { setInfo(false); setConfirming(c); };
  // cancelling: kept quiet and at the bottom, so nobody taps it by accident; not once the item
  // was handed over (booking_transition allows no cancel from picked_up)
  const cancelLink = isOpen(b.status) && b.status !== 'picked_up' && (b.role === 'renter' || b.status !== 'requested') ? (
    <div className="bk-cancel">
      <button type="button" disabled={busy} onClick={() => ask(b.role === 'renter' ? {
        title: b.status === 'requested' ? 'לבטל את הבקשה?' : 'לבטל את ההזמנה?', danger: true, ok: 'כן, לבטל', cancel: 'לא, להשאיר',
        text: `נעדכן את ${other} שביטלת. ${b.status === 'requested' ? 'לא חויבת בכלום.' : 'אם כבר שילמת, ההחזר לפי מדיניות הביטול.'}`,
        run: () => act('cancelled_by_renter', 'ההזמנה בוטלה'),
      } : {
        title: 'לבטל הזמנה שכבר אישרת?', danger: true, ok: 'כן, לבטל', cancel: 'לא, להשאיר',
        text: `${other} סומך/ת על האישור שלך ותכנן/ה לפיו. ביטול אחרי אישור נרשם לך כ"נקודת אמינות": זה נשאר בחשבון שלך, ונקודות אמינות עלולות להוביל להשעיה או להסרה מהאתר.`,
        run: () => act('cancelled_by_owner', 'ההזמנה בוטלה'),
      })}>ביטול {b.status === 'requested' ? 'הבקשה' : 'ההזמנה'}</button>
    </div>
  ) : null;

  return (
    <main id="main" className="wrap bk-page bk-one">
      <nav className="crumbs" aria-label="מיקום בעמוד">
        <Link href="/account/bookings">ההשכרות שלי</Link><Icon name="chev-l" /><span aria-current="page">{b.item_title}</span>
      </nav>
      <div className="bk-grid">
        <section className="chat-shell" aria-label={`ההזמנה עם ${other}`}>
          <header className="chat-head">
            <Link href="/account/bookings" className="icon-btn chat-back" aria-label="חזרה להשכרות שלי"><Icon name="chev-r" /></Link>
            <Link href={profileHref(b.other_id)} className="chat-who" aria-label={`הפרופיל של ${other}`}>
              <Avatar name={b.other_first_name} path={b.other_avatar_path} size={42} />
              <span className="chat-who-txt">
                <b>{other}</b>
                <span>{b.item_title}</span>
                {record && record.split(' · ').map(t => <span key={t} className="chat-rec">{t}</span>)}
              </span>
            </Link>
            <RoleTag role={b.role} />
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
