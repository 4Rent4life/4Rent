'use client';
// My bookings (/account/bookings): requests to me and my rentals, with tabs by status.
// Also used by /account/items, which shows "הפריטים שלי" (account/MyItems.tsx).
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { chatOpen, didNotHappen, isOpen, isUpcoming, rangeShort, tookPlace, statusInfo, timeLeft, whenShort, type BookingRow } from '@/lib/booking';
import { setBookingStatus, setItemStatus, type MyItem } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { ConfirmDialog, type Confirm } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';
import { useMineCtx } from './useMine';
import { Avatar, coverOf, StatusPill } from './BookingBits';
import { PriceDialog, ItemsList } from '@/components/account/MyItems';

type Tab = 'upcoming' | 'past';

const TABS: Tab[] = ['upcoming', 'past'];

const TAB_LABEL: Record<Tab, string> = { upcoming: 'הזמנות עתידיות', past: 'הזמנות קודמות' };

/** view "bookings": requests to me and my rentals. view "items": the items I published. */
export function BookingsPage({ view = 'bookings' }: { view?: 'bookings' | 'items' }) {
  const s = useStore();
  const { rows, items, err, load, mine } = useMineCtx();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [acting, setActing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<Confirm | null>(null);

  const pending = mine.owner.filter(r => r.status === 'requested').length;

  const answer = async (r: BookingRow, to: 'approved' | 'declined', sure = false) => {
    if (to === 'declined' && !sure) {
      setConfirming({ title: 'הפריט לא פנוי בתאריכים האלה?', danger: true, ok: 'כן, לדחות', cancel: 'חזרה',
        text: `נשלח ל${r.other_first_name ?? 'השוכר'} הודעה שהפריט לא פנוי. הוא/היא לא חויב/ה בכלום.`, run: () => answer(r, to, true) });
      return;
    }
    setActing(r.id);
    try {
      await setBookingStatus(r.id, to);
      s.toast(to === 'approved' ? `אישרת. ${r.other_first_name ?? 'השוכר'} קיבל/ה הודעה, והצ'אט ביניכם פתוח` : 'הבקשה נדחתה');
      await load(); s.refreshInbox();
    } catch (e) { s.toast(errorText(e)); }
    finally { setActing(null); }
  };

  const byStart = (a: BookingRow, b: BookingRow) => a.first_day.localeCompare(b.first_day);
  const byEndDesc = (a: BookingRow, b: BookingRow) => b.last_day.localeCompare(a.last_day);
  const all = rows ?? [];
  const toMe = all.filter(r => r.role === 'owner' && isUpcoming(r)).sort(byStart);
  const fromMe = all.filter(r => r.role === 'renter' && isUpcoming(r)).sort(byStart);
  const done = all.filter(tookPlace).sort(byEndDesc);
  const gone = all.filter(didNotHappen).sort(byEndDesc);
  const upcomingBadge = pending + [...toMe, ...fromMe].reduce((a, r) => a + (r.status === 'requested' ? 0 : r.unread), 0);
  const step = (dir: 1 | -1) => setTab(t => TABS[(TABS.indexOf(t) + dir + TABS.length) % TABS.length]);

  const [pricing, setPricing] = useState<MyItem | null>(null);
  // pause / resume / remove one of my items
  const itemAction = async (it: MyItem, to: 'active' | 'paused' | 'removed', sure = false) => {
    const open = mine.owner.filter(r => r.item_id === it.id && isOpen(r.status)).length;
    if (to === 'removed' && !sure) {
      setConfirming({ title: `להסיר את ${it.title}?`, danger: true, ok: 'כן, להסיר', cancel: 'חזרה',
        text: open ? `יש ${open} הזמנות פתוחות על הפריט. הן לא יבוטלו אוטומטית, כדאי לתאם קודם עם השוכרים. הפריט ייעלם מהאתר.` : 'הפריט ייעלם מהאתר ומהחיפוש. אי אפשר לבטל את ההסרה.',
        run: () => itemAction(it, to, true) });
      return;
    }
    setActing(-it.id);
    try {
      await setItemStatus(it.id, to);
      s.toast(to === 'paused' ? 'הפריט הושהה ולא מופיע באתר' : to === 'active' ? 'הפריט חזר להופיע באתר' : 'הפריט הוסר');
      await load();
    } catch (e) { s.toast(errorText(e)); }
    finally { setActing(null); }
  };

  const loading = !err && (view === 'items' ? !items : !rows) && (
    <ul className="bk-list" aria-busy="true" aria-label="טוען">
      {[0, 1, 2].map(i => <li key={i} className="bk-row sk-row"><span className="sk bk-thumb" /><span className="sk sk-line" /></li>)}
    </ul>
  );
  const failed = err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>;

  if (view === 'items') return (
    <>
      <div className="bk-head">
        <h1>המודעות שלי</h1>
      </div>
      {failed}{loading}
      {items && <ItemsList items={items} bookings={mine.owner} acting={acting} onAction={itemAction} onPublish={() => s.open('publish', true)} onPrice={setPricing} />}
      <PriceDialog it={pricing} onClose={() => setPricing(null)} onSaved={async () => { setPricing(null); s.toast('המחיר עודכן'); await load(); }} />
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
    </>
  );

  return (
    <>
      <div className="bk-head">
        <h1>ההזמנות שלי</h1>
        <div className="bk-tabs" role="tablist" aria-label="סוג ההזמנות"
          onKeyDown={e => { if (e.key === 'ArrowLeft') step(1); if (e.key === 'ArrowRight') step(-1); }}>
          {TABS.map(t => {
            const badge = t === 'upcoming' ? upcomingBadge : 0;
            return (
              <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls="bk-panel" aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}>
                {TAB_LABEL[t]}
                {badge > 0 && <span className="pill-count">{badge}<span className="sr-only"> חדשים</span></span>}
              </button>
            );
          })}
        </div>
      </div>

      <section id="bk-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="bk-panel">
        {failed}{loading}
        {rows && tab === 'upcoming' && (
          <>
            <BkList title="בקשות להשכרה אליי" rows={toMe} acting={acting} onAnswer={answer}
              empty={<>כשמישהו יבקש לשכור פריט שלך, הבקשה תופיע כאן ויישלח מייל. <button type="button" className="link-btn" onClick={() => s.open('publish', true)}>לפרסום פריט</button></>} />
            <BkList title="בקשות שהגשתי" rows={fromMe}
              empty={<>מוצאים פריט, בוחרים תאריכים ושולחים בקשה. התשובה תגיע לכאן. <Link href="/#items" className="link-btn">לחיפוש פריטים</Link></>} />
          </>
        )}
        {rows && tab === 'past' && (
          <>
            <BkList title="הסתיימו בהצלחה" rows={done} muted empty="השכרות שהתקיימו יופיעו כאן אחרי התאריכים שלהן." />
            <BkList title="בוטלו או לא יצאו לפועל" rows={gone} muted empty="אין הזמנות שבוטלו." />
          </>
        )}
      </section>
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}

export function BkList({ title, rows, acting, onAnswer, muted, empty }: {
  title: string; rows: BookingRow[]; acting?: number | null; muted?: boolean;
  onAnswer?: (r: BookingRow, to: 'approved' | 'declined') => void;   // without it: rows only, no answer buttons
  empty?: ReactNode;                                                   // shown under the title when there are no rows
}) {
  if (!rows.length) return empty ? <><h2 className="bk-sub">{title}</h2><p className="bk-none">{empty}</p></> : null;
  return (
    <>
      <h2 className="bk-sub">{title}{rows.length > 1 && <span className="tab-n"> {rows.length}</span>}</h2>
      <ul className={`bk-list${muted ? ' muted' : ''}`}>
        {rows.map(r => {
          const ask = !!onAnswer && r.role === 'owner' && r.status === 'requested';
          const left = r.status === 'requested' ? timeLeft(r.expires_at) : null;
          const photo = coverOf(r);
          const chat = chatOpen(r.status);
          // before the chat opens: the request note; afterwards a button into the chat (no message preview)
          const preview = chat ? null
            : r.request_message ? `״${r.request_message}״` : r.role === 'owner' ? 'בקשה חדשה להשכרה' : 'בקשה נשלחה';
          const pickupDay = r.status === 'paid' && r.first_day.slice(0, 10) <= new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
          const payNow = r.role === 'renter' && r.status === 'approved';
          return (
            <li key={r.id} className={`bk-row${r.unread ? ' unread' : ''}${ask ? ' ask' : ''}`}>
              <Link href={`/bookings/${r.id}`} className="bk-main" aria-label={`${r.item_title}, ${r.other_first_name ?? ''}, ${rangeShort(r.first_day, r.last_day)}, ${statusInfo(r.status, r.role).label}${r.unread ? `, ${r.unread} חדשות` : ''}`}>
                <span className="bk-thumb">
                  {photo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={photo} alt="" loading="lazy" />
                    : <Icon name="key" />}
                  <Avatar name={r.other_first_name} path={r.other_avatar_path} size={26} />
                </span>
                <span className="bk-txt">
                  <span className="bk-top">
                    <b>{r.other_first_name ?? '—'}</b>
                    <small>{whenShort(r.last_message_at ?? r.created_at)}</small>
                  </span>
                  <span className="bk-item">{r.item_title} · {rangeShort(r.first_day, r.last_day)}</span>
                  {preview && (
                    <span className="bk-bottom">
                      <span className="bk-preview">{preview}</span>
                      {r.unread > 0 && <span className="pill-count" aria-hidden="true">{r.unread}</span>}
                    </span>
                  )}
                  <span className="bk-meta"><StatusPill r={r} />{left && <span className="bk-left"><Icon name="clock" />{left} לענות</span>}</span>
                </span>
              </Link>
              {ask && (
                <div className="bk-actions">
                  <button type="button" className="btn-primary sm" disabled={acting === r.id} onClick={() => onAnswer?.(r, 'approved')}><Icon name="check" />פנוי, מאשר/ת</button>
                  <button type="button" className="btn-ghost sm" disabled={acting === r.id} onClick={() => onAnswer?.(r, 'declined')}>לא פנוי</button>
                </div>
              )}
              {chat && (
                <div className="bk-actions">
                  {pickupDay && <Link href={`/bookings/${r.id}/pickup`} className="btn-primary sm"><Icon name="camera" />יום האיסוף</Link>}
                  {payNow && <Link href={`/bookings/${r.id}`} className="btn-primary sm"><Icon name="lock" />לתשלום דמי התפעול</Link>}
                  <Link href={`/bookings/${r.id}`} className={`${pickupDay || payNow ? 'btn-ghost' : 'btn-primary'} sm bk-chat-btn`}
                    aria-label={`כניסה לצ'אט עם ${r.other_first_name ?? ''}${r.unread ? `, ${r.unread} הודעות חדשות` : ''}`}>
                    <Icon name="chat" />כניסה לצ&apos;אט{r.unread > 0 && <span className="pill-count" aria-hidden="true">{r.unread}</span>}
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
