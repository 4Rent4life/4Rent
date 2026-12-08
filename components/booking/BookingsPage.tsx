'use client';
// My bookings (/account/bookings): requests to me and my rentals, with tabs by status.
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { againHref, chatOpen, didNotHappen, isUpcoming, rangeShort, tookPlace, statusInfo, timeLeft, whenShort, type BookingRow } from '@/lib/booking';
import { setBookingStatus } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { ConfirmDialog, type Confirm } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';
import { renterLine, type RenterRecord } from '@/lib/badges';
import { useMineCtx } from './useMine';
import { useRenterRecords } from './useRenterRecords';
import { Avatar, coverOf, StatusPill } from './BookingBits';
import { ApproveDialog } from './ApproveDialog';

type Tab = 'upcoming' | 'past';

const TABS: Tab[] = ['upcoming', 'past'];

const TAB_LABEL: Record<Tab, string> = { upcoming: 'השכרות קיימות', past: 'השכרות קודמות' };

/** Requests to me and my rentals. */
export function BookingsPage() {
  const s = useStore();
  const { rows, err, load, mine } = useMineCtx();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [acting, setActing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<Confirm | null>(null);
  const [approving, setApproving] = useState<BookingRow | null>(null);   // the rental terms first

  const pending = mine.owner.filter(r => r.status === 'requested').length;

  const answer = async (r: BookingRow, to: 'approved' | 'declined', sure = false) => {
    if (to === 'approved' && !sure) { setApproving(r); return; }
    if (to === 'declined' && !sure) {
      setConfirming({ title: 'הפריט לא פנוי בתאריכים האלה?', danger: true, ok: 'כן, לדחות', cancel: 'חזרה',
        text: `נשלח ל${r.other_first_name ?? 'השוכר'} הודעה שהפריט לא פנוי. הוא/היא לא חויב/ה בכלום.`, run: () => answer(r, to, true) });
      return;
    }
    setActing(r.id);
    try {
      await setBookingStatus(r.id, to);
      s.toast(to === 'approved' ? 'אישרת. הצ׳אט ביניכם פתוח' : 'הבקשה נדחתה');
      setApproving(null); await load(); s.refreshInbox();
    } catch (e) { s.toast(errorText(e), 'err'); }
    finally { setActing(null); }
  };

  const byStart = (a: BookingRow, b: BookingRow) => a.first_day.localeCompare(b.first_day);
  const byEndDesc = (a: BookingRow, b: BookingRow) => b.last_day.localeCompare(a.last_day);
  const all = rows ?? [];
  const toMe = all.filter(r => r.role === 'owner' && isUpcoming(r)).sort(byStart);
  const records = useRenterRecords(toMe);
  const fromMe = all.filter(r => r.role === 'renter' && isUpcoming(r)).sort(byStart);
  const done = all.filter(tookPlace).sort(byEndDesc);
  const gone = all.filter(didNotHappen).sort(byEndDesc);
  const upcomingBadge = pending + [...toMe, ...fromMe].reduce((a, r) => a + (r.status === 'requested' ? 0 : r.unread), 0);
  const step = (dir: 1 | -1) => setTab(t => TABS[(TABS.indexOf(t) + dir + TABS.length) % TABS.length]);

  const loading = !err && !rows && (
    <ul className="bk-list" aria-busy="true" aria-label="טוען">
      {[0, 1, 2].map(i => <li key={i} className="bk-row sk-row"><span className="sk bk-thumb" /><span className="sk sk-line" /></li>)}
    </ul>
  );
  const failed = err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>;

  return (
    <>
      <div className="bk-head">
        <h1>ההשכרות שלי</h1>
        <div className="bk-tabs" role="tablist" aria-label="סוג ההשכרות"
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
            <BkList title="מושכר ממני" rows={toMe} acting={acting} onAnswer={answer} records={records}
              empty={<>כשמישהו יבקש לשכור פריט שלך, הבקשה תופיע כאן ויישלח מייל. <button type="button" className="link-btn" onClick={() => s.open('publish', true)}>לפרסום פריט</button></>} />
            <BkList title="בקשות שהגשתי" rows={fromMe}
              empty={<>מוצאים פריט, בוחרים תאריכים ושולחים בקשה. התשובה תגיע לכאן. <Link href="/#items" className="link-btn">לחיפוש פריטים</Link></>} />
          </>
        )}
        {rows && tab === 'past' && (
          <>
            <BkList title="הסתיימו בהצלחה" rows={done} muted again={new Set(s.items.map(i => i.id))} empty="השכרות שהתקיימו יופיעו כאן אחרי התאריכים שלהן." />
            <BkList title="בוטלו או לא יצאו לפועל" rows={gone} muted empty="אין הזמנות שבוטלו." />
          </>
        )}
      </section>
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
      <ApproveDialog b={approving} clashes={approving ? clashCount(approving, mine.owner) : 0} open={!!approving} busy={acting !== null} onClose={() => setApproving(null)} onApprove={() => approving && answer(approving, 'approved', true)} />
    </>
  );
}

/** Other waiting requests for the same item on overlapping dates (approving one declines them). */
const clashCount = (r: BookingRow, all: BookingRow[]) => all.filter(o => o.id !== r.id && o.role === 'owner' && o.status === 'requested'
  && o.item_id === r.item_id && o.first_day <= r.last_day && r.first_day <= o.last_day).length;

export function BkList({ title, rows, acting, onAnswer, muted, empty, records, again }: {
  title: string; rows: BookingRow[]; acting?: number | null; muted?: boolean;
  onAnswer?: (r: BookingRow, to: 'approved' | 'declined') => void;   // without it: rows only, no answer buttons
  empty?: ReactNode;                                                   // shown under the title when there are no rows
  records?: Map<string, RenterRecord>;                                 // owner rows: the renter's record on the site
  again?: Set<number>;                                                 // finished rentals: items still listed get "להזמין שוב"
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
          // paid or the item is out now: the handover page (documenting the pickup, then the return)
          const handover = r.status === 'paid' || r.status === 'picked_up';
          const payNow = r.role === 'renter' && r.status === 'approved';
          const record = r.role === 'owner' && r.status === 'requested' ? renterLine(records?.get(r.other_id)) : null;
          // another waiting request for the same item on overlapping dates: approving one declines the other
          const clash = ask && clashCount(r, rows) > 0;
          return (
            <li key={r.id} className={`bk-row${r.unread ? ' unread' : ''}${ask ? ' ask' : ''}`}>
              <Link href={`/bookings/${r.id}`} className="bk-main" aria-label={`${r.item_title}, ${r.other_first_name ?? ''}, ${rangeShort(r.first_day, r.last_day)}, ${statusInfo(r.status, r.role).label}${r.unread ? `, ${r.unread} חדשות` : ''}`}>
                <span className="bk-thumb">
                  {photo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={photo} alt="" loading="lazy" />
                    : <Icon name="key" />}
                </span>
                <span className="bk-txt">
                  <span className="bk-top">
                    <b>{r.item_title}</b>
                    <small>{whenShort(r.last_message_at ?? r.created_at)}</small>
                  </span>
                  <span className="bk-who">
                    <Avatar name={r.other_first_name} path={r.other_avatar_path} size={20} />
                    {r.role === 'owner' ? 'בהשכרה ל' : 'שוכרים מ'}{r.other_first_name ?? (r.role === 'owner' ? 'השוכר' : 'בעל הפריט')}
                  </span>
                  <span className="bk-item"><Icon name="cal" />{rangeShort(r.first_day, r.last_day)}</span>
                  {clash && <span className="bk-clash"><Icon name="cal" />יש בקשה נוספת לאותם תאריכים</span>}
                  {record && <span className="bk-renter"><Icon name="user" />{record}</span>}
                  {preview && (
                    <span className="bk-bottom">
                      <span className="bk-preview">{preview}</span>
                      {r.unread > 0 && <span className="pill-count" aria-hidden="true">{r.unread}</span>}
                    </span>
                  )}
                  <span className="bk-meta"><StatusPill r={r} />{left && <span className="bk-left"><Icon name="clock" />{r.role === 'owner' ? `נותרו לך ${left} לענות` : `ל${r.other_first_name ?? 'בעל הפריט'} נותרו ${left} לענות`}</span>}</span>
                </span>
              </Link>
              {ask && (
                <div className="bk-actions">
                  <button type="button" className="btn-primary sm" disabled={acting === r.id} onClick={() => onAnswer?.(r, 'approved')}><Icon name="check" />פנוי, מאשר/ת</button>
                  <button type="button" className="btn-ghost sm" disabled={acting === r.id} onClick={() => onAnswer?.(r, 'declined')}>לא פנוי</button>
                </div>
              )}
              {again && r.role === 'renter' && again.has(r.item_id) && (
                <div className="bk-actions">
                  <Link href={againHref(r)} className="btn-primary sm"><Icon name="cal" />להזמין שוב</Link>
                </div>
              )}
              {chat && (
                <div className="bk-actions">
                  {handover && <Link href={`/bookings/${r.id}/pickup`} className="btn-primary sm"><Icon name="camera" />{r.status === 'paid' ? 'תיעוד המסירה' : 'תיעוד ההחזרה'}</Link>}
                  {payNow && <Link href={`/bookings/${r.id}`} className="btn-primary sm"><Icon name="lock" />לשריון הפריט</Link>}
                  <Link href={`/bookings/${r.id}`} className={`${handover || payNow ? 'btn-ghost' : 'btn-primary'} sm bk-chat-btn`}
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
