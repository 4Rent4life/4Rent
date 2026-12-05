'use client';
// /account/chats: every booking with an open conversation, newest first.
import Link from 'next/link';
import { useMemo } from 'react';
import { chatOpen, dayMid, daysIn, daysText, type BookingRow } from '@/lib/booking';
import { Avatar, StatusPill, coverOf } from '@/components/booking/BookingBits';
import { useMineCtx } from '@/components/booking/useMine';
import { Icon } from '@/components/ui/Icon';

// ---------------------------------------------------------------------------
// Chats: every booking with an open conversation, newest first
// ---------------------------------------------------------------------------
export function AccountChats() {
  const { rows, err, load } = useMineCtx();
  const chats = useMemo(() => (rows ?? [])
    .filter(r => chatOpen(r.status) || r.last_message)
    .sort((a, b) => Date.parse(b.last_message_at ?? b.created_at) - Date.parse(a.last_message_at ?? a.created_at)), [rows]);
  return (
    <>
      <div className="bk-head"><h1>צ&apos;אטים</h1></div>
      {err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>}
      {!rows && !err && <ul className="bk-list" aria-busy="true" aria-label="טוען">{[0, 1, 2].map(i => <li key={i} className="bk-row sk-row"><span className="sk bk-thumb" /><span className="sk sk-line" /></li>)}</ul>}
      {rows && !chats.length && (
        <div className="bk-empty">
          <span className="bk-empty-ic"><Icon name="chat" /></span>
          <h2>עוד אין צ&apos;אטים</h2>
          <p>הצ&apos;אט נפתח אחרי שבעל הפריט מאשר שהפריט פנוי בתאריכים. מאותו רגע אפשר לתאם כאן את האיסוף.</p>
          <Link href="/account/bookings" className="btn-primary">להזמנות שלי</Link>
        </div>
      )}
      {chats.length > 0 && (
        <>
          <ChatGroup title="הפריטים שלך, בהשכרה לאחרים" tone="owner" rows={chats.filter(r => r.role === 'owner')} />
          <ChatGroup title="פריטים ששכרת מאחרים" tone="renter" rows={chats.filter(r => r.role === 'renter')} />
        </>
      )}
    </>
  );
}

function ChatGroup({ title, tone, rows }: { title: string; tone: 'owner' | 'renter'; rows: BookingRow[] }) {
  if (!rows.length) return null;
  return (
    <section className="cg" aria-label={title}>
      <h2 className={`cg-title ${tone}`}><Icon name={tone === 'owner' ? 'key' : 'bag'} />{title}<span className="tab-n"> {rows.length}</span></h2>
      <ul className="cg-list">{rows.map(r => <ChatRow key={r.id} r={r} />)}</ul>
    </section>
  );
}

/** One conversation: the item first, then who it is with, the dates and whether anything new arrived. */
function ChatRow({ r }: { r: BookingRow }) {
  const photo = coverOf(r, 200);
  const owner = r.role === 'owner';
  const name = r.other_first_name ?? (owner ? 'השוכר' : 'בעל הפריט');
  const n = daysIn(r.first_day, r.last_day);
  const dates = r.first_day === r.last_day ? dayMid(r.first_day) : `${dayMid(r.first_day)} – ${dayMid(r.last_day)}`;
  return (
    <li>
      <Link href={`/bookings/${r.id}`} className={`cr ${owner ? 'owner' : 'renter'}${r.unread ? ' unread' : ''}`}
        aria-label={`${r.item_title}, ${owner ? `בהשכרה ל${name}` : `שכירה מ${name}`}, ${dates}, ${r.unread ? `${r.unread} הודעות חדשות` : 'אין הודעות חדשות'}`}>
        <span className="cr-photo">
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} alt="" loading="lazy" />
            : <Icon name="key" />}
        </span>
        <span className="cr-body">
          <b className="cr-title">{r.item_title}</b>
          <span className="cr-who">
            <Avatar name={r.other_first_name} path={r.other_avatar_path} size={22} />
            {owner ? `בהשכרה ל${name}` : `שוכרים מ${name}`}
          </span>
          <span className="cr-dates"><Icon name="cal" />{dates}<small> · {daysText(n)}</small></span>
        </span>
        <span className="cr-side">
          {r.unread > 0
            ? <span className="cr-new">{r.unread === 1 ? 'הודעה חדשה' : `${r.unread} הודעות חדשות`}</span>
            : <span className="cr-none">אין הודעות חדשות</span>}
          <StatusPill r={r} />
          <Icon name="chev-l" className="cr-go" />
        </span>
      </Link>
    </li>
  );
}
