'use client';
// One booking in the lists (My rentals, the overview): who and what, the dates, the other
// request on the same dates, the renter's note, one status bar and the action buttons.
import Link from 'next/link';
import { againHref, chatOpen, rangeShort, statusInfo, timeLeft, whenShort, type BookingRow } from '@/lib/booking';
import { renterLine, type RenterRecord } from '@/lib/badges';
import { Icon } from '@/components/ui/Icon';
import { Avatar, coverOf } from './BookingBits';

/** Other waiting requests for the same item on overlapping dates (approving one declines them). */
export const clashCount = (r: BookingRow, all: BookingRow[]) => all.filter(o => o.id !== r.id && o.role === 'owner' && o.status === 'requested'
  && o.item_id === r.item_id && o.first_day <= r.last_day && r.first_day <= o.last_day).length;

type Props = {
  r: BookingRow; all: BookingRow[]; acting?: number | null;
  onAnswer?: (r: BookingRow, to: 'approved' | 'declined') => void;   // without it: no answer buttons
  record?: RenterRecord;                                              // owner rows: the renter's record on the site
  again?: boolean;                                                    // a finished rental whose item is still listed
};

export function BookingCard({ r, all, acting, onAnswer, record, again }: Props) {
  const ask = !!onAnswer && r.role === 'owner' && r.status === 'requested';
  const left = r.status === 'requested' ? timeLeft(r.expires_at) : null;
  const photo = coverOf(r);
  const chat = chatOpen(r.status);
  const note = chat ? null : r.request_message ? `״${r.request_message}״` : null;   // before the chat opens: the request note
  // paid or the item is out now: the handover page (documenting the pickup, then the return)
  const handover = r.status === 'paid' || r.status === 'picked_up';
  const payNow = r.role === 'renter' && r.status === 'approved';
  const recordText = r.role === 'owner' && r.status === 'requested' ? renterLine(record) : null;
  const clash = ask && clashCount(r, all) > 0;
  const st = statusInfo(r.status, r.role);
  const other = r.other_first_name ?? (r.role === 'owner' ? 'השוכר' : 'בעל הפריט');
  return (
    <li className={`bk-row${r.unread ? ' unread' : ''}${ask ? ' ask' : ''}`}>
      <Link href={`/bookings/${r.id}`} className="bk-main" aria-label={`${r.item_title}, ${r.other_first_name ?? ''}, ${rangeShort(r.first_day, r.last_day)}, ${st.label}${r.unread ? `, ${r.unread} חדשות` : ''}`}>
        <span className="bk-id">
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
              {r.role === 'owner' ? 'בהשכרה ל' : 'שוכרים מ'}{other}
            </span>
          </span>
        </span>
        <span className="bk-chips">
          <span className="bk-item"><Icon name="cal" />{rangeShort(r.first_day, r.last_day)}</span>
          {clash && <span className="bk-clash"><Icon name="alert" />יש בקשה נוספת לאותם תאריכים</span>}
          {recordText && <span className="bk-renter"><Icon name="user" />{recordText}</span>}
        </span>
        {note && <span className="bk-note"><small><Icon name="chat" />הודעה:</small><span>{note}</span></span>}
        <span className={`bk-bar ${st.tone}`}>
          <Icon name={st.icon} />{st.label}
          {left && <><i aria-hidden="true">•</i>{r.role === 'owner' ? `נותרו לך ${left} לענות` : `ל${other} נותרו ${left} לענות`}</>}
        </span>
      </Link>
      {ask && (
        <div className="bk-actions">
          <button type="button" className="btn-primary sm" disabled={acting === r.id} onClick={() => onAnswer?.(r, 'approved')}><Icon name="check" />פנוי, מאשר/ת</button>
          <button type="button" className="btn-ghost sm" disabled={acting === r.id} onClick={() => onAnswer?.(r, 'declined')}>לא פנוי</button>
        </div>
      )}
      {again && r.role === 'renter' && (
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
}
