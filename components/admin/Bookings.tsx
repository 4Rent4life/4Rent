'use client';
// Bookings: list with status filter, and one booking with both sides, money, pickup
// progress, payments, the chat (behind a logged reason), notes and a system cancel.
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { adminCall, dateShort, dateTime, ils, phone, useAdmin } from '@/lib/admin-client';
import { ACTION_LABEL, type BookingAdminRow, type BookingDetail, type ChatView } from '@/lib/admin-types';
import { isOpen } from '@/lib/booking';
import { Icon } from '../Icon';
import { BookingPill, Err, Notes, Pager, ReasonDialog, STATUS, useFlash } from './ui';

export function AdminBookings() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(''), [term, setTerm] = useState('');
  const [status, setStatus] = useState(sp.get('status') ?? 'all'), [page, setPage] = useState(0);
  const { data, err, loading, reload } = useAdmin<{ rows: BookingAdminRow[]; total: number; size: number }>('bookings', { q: term, status, page }, []);
  return (
    <>
      <div className="adm-page-head">
        <h1>הזמנות</h1>
        <form onSubmit={e => { e.preventDefault(); setPage(0); setTerm(q); }} style={{ display: 'flex', gap: 8 }}>
          <input className="adm-filter" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="מספר הזמנה" aria-label="חיפוש לפי מספר הזמנה" style={{ width: 160 }} />
          <button className="adm-btn" type="submit"><Icon name="search" />חיפוש</button>
        </form>
        <select className="adm-filter" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }} aria-label="סטטוס">
          <option value="all">כל ההזמנות</option><option value="open">פעילות</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>
      <Err text={err} retry={reload} />
      <div className="adm-table-wrap" aria-busy={loading}>
        <table className="adm-table">
          <thead><tr><th>#</th><th>פריט</th><th>שוכר</th><th>בעל הפריט</th><th>תאריכים</th><th>סכום</th><th>דמי תפעול</th><th>נוצרה</th><th>סטטוס</th></tr></thead>
          <tbody>
            {(data?.rows ?? []).map(b => (
              <tr key={b.id} onClick={() => router.push(`/admin/bookings/${b.id}`)}>
                <td className="num"><Link href={`/admin/bookings/${b.id}`} className="adm-link" onClick={e => e.stopPropagation()}>#{b.id}</Link></td>
                <td><b>{b.item}</b></td><td>{b.renter}</td><td>{b.owner}</td>
                <td className="num muted">{dateShort(b.first_day)} – {dateShort(b.last_day)}</td>
                <td className="num">{ils(b.deposit + b.pay_owner)}</td><td className="num">{ils(b.deposit)}</td>
                <td className="num muted">{dateShort(b.created_at)}</td><td><BookingPill s={b.status} /></td>
              </tr>
            ))}
            {data && !data.rows.length && <tr><td colSpan={9} className="adm-empty">לא נמצאו הזמנות</td></tr>}
          </tbody>
        </table>
      </div>
      {data && <Pager page={page} total={data.total} size={data.size} onPage={setPage} />}
    </>
  );
}

export function AdminBooking({ id }: { id: number }) {
  const { data, err, reload } = useAdmin<BookingDetail>('booking', { id }, [id]);
  const [chat, setChat] = useState<ChatView | null>(null);
  const [askChat, setAskChat] = useState(false), [cancel, setCancel] = useState(false), [side, setSide] = useState<'renter' | 'owner'>('renter');
  const [flash, say] = useFlash();
  if (err) return <Err text={err} retry={reload} />;
  if (!data) return <div className="adm-sk" style={{ height: 400 }} />;
  const b = data.booking;
  const steps: [string, string | null][] = [
    ['בקשה נשלחה', b.created_at], ['בעל הפריט ענה', b.responded_at], ['דמי תפעול שולמו', b.paid_at],
    ['בעל הפריט אישר מצב', b.pickup_ok_owner_at], ['השוכר אישר מצב', b.pickup_ok_renter_at], ['נמסר', b.picked_up_at],
    ['השוכר סימן "העברתי"', b.owner_payment_sent_at], ['בעל הפריט סימן "קיבלתי"', b.owner_payment_received_at], ['הסתיים', b.completed_at],
  ];
  return (
    <>
      <Link href="/admin/bookings" className="adm-back"><Icon name="chev-r" />כל ההזמנות</Link>
      <div className="adm-detail">
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="adm-card">
            <div className="adm-card-head">
              <h2 style={{ fontFamily: 'var(--display)', fontWeight: 400, fontSize: '1.4rem' }}>הזמנה #{b.id} · {b.item}</h2>
              <BookingPill s={b.status} />
            </div>
            <dl className="adm-dl">
              <dt>תאריכים</dt><dd>{dateShort(b.first_day)} – {dateShort(b.last_day)} ({b.units} יחידות)</dd>
              <dt>שוכר</dt><dd><Link className="adm-link" href={`/admin/users/${b.renter_id}`}>{b.renter}</Link> · <span dir="ltr">{phone(b.renter_phone)}</span> · {b.renter_email}</dd>
              <dt>בעל הפריט</dt><dd><Link className="adm-link" href={`/admin/users/${b.owner_id}`}>{b.owner}</Link> · <span dir="ltr">{phone(b.owner_phone)}</span> · {b.owner_email}</dd>
              <dt>כתובת איסוף</dt><dd>{b.pickup_address || '—'}</dd>
              {b.request_message && <><dt>הודעת הבקשה</dt><dd>״{b.request_message}״</dd></>}
            </dl>
          </section>

          <section className="adm-card">
            <h2 style={{ marginBottom: 12 }}>כסף</h2>
            <dl className="adm-dl">
              <dt>מחיר שקבע בעל הפריט</dt><dd>{ils(b.price)}</dd>
              <dt>השוכר משלם בסך הכול</dt><dd>{ils(b.deposit + b.pay_owner)}</dd>
              <dt>דמי תפעול באתר</dt><dd>{ils(b.deposit)} <small style={{ color: 'var(--muted)' }}>(שוכר {ils(b.renter_fee)} + משכיר {ils(b.owner_fee)}, מתוכם מע״מ {ils(b.vat)})</small></dd>
              <dt>ישירות לבעל הפריט</dt><dd>{ils(b.pay_owner)}</dd>
            </dl>
            {data.payments.length > 0 && (
              <ul className="adm-feed" style={{ marginTop: 12 }}>{data.payments.map(p => (
                <li key={p.id}><div className="row"><span className={`k ${p.kind === 'refund' ? 'k-ember' : 'k-mint'}`}><Icon name="doc" /></span>
                  <span className="t"><b>{p.kind === 'refund' ? 'החזר' : 'חיוב'} · {p.provider === 'test' ? 'תשלום בדיקה' : p.provider}</b><small>{dateTime(p.created_at)} · {p.status}</small></span>
                  <span className="amt">{ils(p.amount)}</span></div></li>
              ))}</ul>
            )}
          </section>

          <section className="adm-card">
            <div className="adm-card-head"><h2>צ&apos;אט ותמונות מהאיסוף</h2>{!chat && <button type="button" className="adm-btn" onClick={() => setAskChat(true)}><Icon name="lock" />הצגה</button>}</div>
            {!chat ? <p style={{ color: 'var(--muted)', margin: 0, fontSize: 14 }}>מוסתר כברירת מחדל. הצגה דורשת סיבה, ונרשמת ביומן הפעולות.</p> : (
              <>
                {chat.messages.length ? <ul className="adm-chat">{chat.messages.map(m => <li key={m.id}><small>{m.sender} · {dateTime(m.created_at)}</small><div>{m.body}</div></li>)}</ul> : <p className="adm-empty">אין הודעות</p>}
                {chat.media.length > 0 && <ul className="adm-media">{chat.media.map(m => (
                  <li key={m.id}><a href={m.url} target="_blank" rel="noopener noreferrer" title={`${m.uploader} · ${dateTime(m.created_at)}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {m.type === 'image' ? <img src={m.url} alt={`תמונה של ${m.uploader}`} /> : <video src={m.url} muted playsInline preload="metadata" />}
                  </a></li>
                ))}</ul>}
              </>
            )}
          </section>
        </div>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="adm-card">
            <h2 style={{ marginBottom: 10 }}>התקדמות</h2>
            <ul className="adm-feed">{steps.map(([l, at]) => (
              <li key={l}><div className="row" style={{ padding: '7px 2px' }}><i className={`dot ${at ? 'ok' : ''}`} style={at ? undefined : { background: 'var(--dim)' }} />
                <span className="t" style={{ color: at ? 'var(--text)' : 'var(--muted)' }}>{l}</span><small style={{ color: 'var(--muted)' }}>{at ? dateTime(at) : ''}</small></div></li>
            ))}</ul>
          </section>
          {isOpen(b.status) && (
            <section className="adm-card">
              <h2 style={{ marginBottom: 8 }}>ביטול בשם המערכת</h2>
              <p style={{ color: 'var(--muted)', fontSize: 13.5, margin: '0 0 12px' }}>למשל במחלוקת. שני הצדדים יקבלו הודעה.</p>
              <button type="button" className="adm-btn danger" onClick={() => setCancel(true)}>ביטול ההזמנה</button>
            </section>
          )}
          <Notes type="booking" id={String(b.id)} initial={data.notes} />
          {data.log.length > 0 && (
            <section className="adm-card">
              <h2 style={{ marginBottom: 10 }}>היסטוריית ניהול</h2>
              <ul className="adm-feed">{data.log.map(l => <li key={l.id}><div className="row"><span className="t"><b>{ACTION_LABEL[l.action] ?? l.action}</b><small>{l.admin} · {dateTime(l.at)}{l.reason ? ` · ${l.reason}` : ''}</small></span></div></li>)}</ul>
            </section>
          )}
        </aside>
      </div>

      <ReasonDialog open={askChat} title="הצגת הצ'אט והתמונות" text="אלה תכתובות פרטיות בין שני משתמשים. הצפייה נרשמת ביומן הפעולות." ok="הצגה" onClose={() => setAskChat(false)}
        onConfirm={async reason => { setChat(await adminCall<ChatView>('bookingChat', { id: b.id, reason })); }} />
      <ReasonDialog open={cancel} title={`ביטול הזמנה #${b.id}`} danger ok="ביטול ההזמנה" onClose={() => setCancel(false)}
        text="ההזמנה תבוטל ושני הצדדים יקבלו מייל. בחרו מי נחשב כמבטל:"
        extra={<div className="adm-field"><select value={side} onChange={e => setSide(e.target.value as 'renter' | 'owner')} aria-label="מי ביטל">
          <option value="renter">השוכר (בלי נקודת אמינות)</option><option value="owner">בעל הפריט (נרשמת לו נקודת אמינות)</option></select></div>}
        onConfirm={async reason => { await adminCall('bookingCancel', { id: b.id, side, reason }); say('ההזמנה בוטלה'); reload(); }} />
      {flash}
    </>
  );
}
