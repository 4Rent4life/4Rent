'use client';
// Bookings: sortable / filterable list; ?id=<booking> opens one booking on the same
// page: both sides, money, pickup progress, payments, the chat (behind a logged
// confirm, logged), notes, a system cancel and marking a waiting refund as done.
import { HandoverReports } from './HandoverReports';
import { HandoverMedia } from './HandoverMedia';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { adminCall, ago, dateShort, dateTime, dayLong, ils, invalidateAdmin, phone, useAdmin, useNow } from '@/lib/admin-client';
import { ACTION_LABEL, bookingHref, itemHref, userHref, type BookingAdminRow, type BookingDetail, type ChatView } from '@/lib/admin-types';
import { disputeChatUntil, isOpen } from '@/lib/booking';
import { Icon } from '@/components/ui/Icon';
import { DataTable, type Col } from './DataTable';
import { BookingPill, Err, Help, Notes, AdminConfirm, STATUS, useFlash } from './ui';

export function AdminBookings() {
  const sp = useSearchParams();
  const id = sp.get('id');
  return id ? <AdminBooking id={Number(id)} /> : <BookingsList />;
}

function BookingsList() {
  const router = useRouter();
  const sp = useSearchParams();
  const now = useNow();
  const { data, err, loading, reload } = useAdmin<BookingAdminRow[]>('bookings');
  const [showTest, setShowTest] = useState(false);
  const rows = (data ?? []).filter(b => showTest || !b.test);
  const st = sp.get('f.status');
  const left = (b: BookingAdminRow) => {
    if (b.status !== 'requested' || !b.expires_at) return null;
    const h = Math.round((Date.parse(b.expires_at) - now) / 36e5);
    return h <= 0 ? 'פגה עכשיו' : `פגה בעוד ${h} שע׳`;
  };
  const cols: Col<BookingAdminRow>[] = [
    { key: 'id', label: 'מספר', sort: 'number', value: b => b.id, render: b => <Link href={bookingHref(b.id)} className="adm-link">#{b.id}</Link>, nowrap: true },
    { key: 'item', label: 'פריט', sort: 'text', value: b => b.item, filter: b => b.item, render: b => <b>{b.item}</b> },
    { key: 'renter', label: 'שוכר', sort: 'text', value: b => b.renter, render: b => <Link href={userHref(b.renter_id)} className="adm-link">{b.renter}</Link> },
    { key: 'owner', label: 'בעל הפריט', sort: 'text', value: b => b.owner, render: b => <Link href={userHref(b.owner_id)} className="adm-link">{b.owner}</Link> },
    { key: 'dates', label: 'תאריכי השכרה', sort: 'date', value: b => b.first_day, render: b => <span title={`${dayLong(b.first_day)} עד ${dayLong(b.last_day)}`}><bdi dir="ltr">{dateShort(b.first_day)} – {dateShort(b.last_day)}</bdi></span>, nowrap: true },
    { key: 'total', label: 'השוכר משלם', sort: 'number', value: b => b.deposit + b.pay_owner, render: b => ils(b.deposit + b.pay_owner), nowrap: true },
    { key: 'fees', label: 'דמי שריון', sort: 'number', value: b => b.deposit, render: b => ils(b.deposit), nowrap: true },
    { key: 'created', label: 'נשלחה', sort: 'date', value: b => b.created_at, render: b => <span title={dateTime(b.created_at)}>{ago(b.created_at, now)}</span>, nowrap: true },
    // "במחלוקת" is one more value of the status filter (a booking in dispute is also completed)
    { key: 'status', label: 'סטטוס', filter: b => (b.dispute ? [b.status, 'disputed'] : b.status),
      filterLabel: v => (v === 'disputed' ? 'במחלוקת' : STATUS[v as keyof typeof STATUS]?.label ?? v), filterOrder: ['disputed', ...Object.keys(STATUS)],
      render: b => <span className="pills"><BookingPill s={b.status} />{b.dispute && <DisputePill />}{left(b) && <span className="pill gray">{left(b)}</span>}</span> },
  ];
  return (
    <>
      <div className="adm-page-head"><h1>הזמנות</h1></div>
      <Err text={err} retry={reload} />
      <DataTable id="bookings" rows={rows} cols={cols} rowKey={b => b.id} loading={loading}
        onRow={b => router.push(bookingHref(b.id))} rowLabel={b => `הזמנה ${b.id}, ${b.item}, לפרטים`}
        search={b => `#${b.id} ${b.id} ${b.item} ${b.renter} ${b.owner}`} searchLabel="חיפוש לפי מספר הזמנה, פריט או שם"
        initial={st ? { filters: { status: [st] } } : null} defaults={{ sort: { key: 'created', dir: 'desc' } }}
        empty="לא נמצאו הזמנות"
        toolbar={<label className="dt-toggle"><input type="checkbox" checked={showTest} onChange={e => setShowTest(e.target.checked)} />להציג גם הזמנות דוגמה</label>} />
    </>
  );
}

const DisputePill = () => <span className="pill sun"><Icon name="eye" />במחלוקת</span>;

/** One side disagreed with the other side's return documentation: who, why, and the two versions. */
function DisputeCard({ b, reports, chatUntil, onPhotos, photosShown }: {
  b: BookingDetail['booking']; reports: BookingDetail['reports']; chatUntil: Date | null; onPhotos: () => void; photosShown: boolean;
}) {
  const r = reports.find(x => x.stage === 'return' && x.answer === 'disputed');
  if (!r || !b.dispute) return null;
  const who = b.dispute.by === 'owner' ? `${b.owner} (בעל הפריט)` : `${b.renter} (השוכר)`;
  const them = b.dispute.by === 'owner' ? `${b.renter} (השוכר)` : `${b.owner} (בעל הפריט)`;
  const owner = reports.find(x => x.stage === 'return' && x.side === 'owner');
  return (
    <section className="adm-card adm-dispute" aria-labelledby="disH">
      <div className="adm-card-head"><h2 id="disH">במחלוקת: לא מסכימים על ההחזרה</h2><DisputePill /></div>
      <dl className="adm-dl">
        <dt>מי לא מסכים/ה</dt><dd>{who} · {r.answered_at ? dateTime(r.answered_at) : ''}</dd>
        <dt>הסיבה</dt><dd className="adm-quote">״{r.answer_note}״</dd>
        <dt>התיעוד של {them}</dt><dd>{r.note ? `״${r.note}״` : 'בלי הערה'}</dd>
        {owner?.outcome && <><dt>לפי בעל הפריט</dt><dd>{owner.outcome === 'ok' ? 'הפריט חזר תקין' : 'הפריט חזר עם הערה או פער'}</dd></>}
        <dt>הצ&apos;אט ביניהם</dt><dd>{chatUntil && chatUntil.getTime() > Date.now() ? `פתוח עד ${dateTime(chatUntil.toISOString())}` : 'נסגר'}</dd>
      </dl>
      <p className="muted-s" style={{ margin: '10px 0 0' }}>4Rent לא מכריעה ביניהם. אפשר להשוות את התמונות מתחילת ההשכרה ומסופה ולהחליט אם לפנות אליהם, להזהיר או לחסום משתמש.</p>
      {!photosShown && <button type="button" className="adm-btn" style={{ marginTop: 12 }} onClick={onPhotos}><Icon name="lock" />הצגת התמונות להשוואה</button>}
    </section>
  );
}

function AdminBooking({ id }: { id: number }) {
  const { data, err, loading, reload } = useAdmin<BookingDetail>('booking', { id });
  const [chat, setChat] = useState<ChatView | null>(null);
  const [askChat, setAskChat] = useState(false), [cancel, setCancel] = useState(false), [refund, setRefund] = useState<BookingDetail['payments'][number] | null>(null), [side, setSide] = useState<'renter' | 'owner'>('renter');
  const [flash, say] = useFlash();
  const back = <Link href="/admin/bookings" className="adm-back"><Icon name="chev-r" />לכל ההזמנות</Link>;
  if (err) return <>{back}<Err text={err} retry={reload} /></>;
  if (loading || !data) return <>{back}<div className="adm-sk" style={{ height: 400 }} /></>;
  const b = data.booking;
  const rep = (stage: 'pickup' | 'return', side: 'owner' | 'renter') => data.reports.find(r => r.stage === stage && r.side === side)?.submitted_at ?? null;
  const steps: [string, string | null][] = [
    ['השוכר שלח בקשה', b.created_at], ['בעל הפריט ענה', b.responded_at], ['השוכר שילם דמי שריון', b.paid_at],
    ['בעל הפריט תיעד את המסירה', rep('pickup', 'owner')], ['השוכר תיעד את המסירה', rep('pickup', 'renter')], ['הפריט נמסר', b.picked_up_at],
    ['השוכר סימן ״העברתי תשלום״', b.owner_payment_sent_at], ['בעל הפריט סימן ״קיבלתי תשלום״', b.owner_payment_received_at],
    ['בעל הפריט תיעד את ההחזרה', rep('return', 'owner')], ['השוכר תיעד את ההחזרה', rep('return', 'renter')], ['ההשכרה הסתיימה', b.completed_at],
  ];
  const cancelled = b.cancelled_at ? `בוטלה ב-${dateTime(b.cancelled_at)}` : null;
  return (
    <>
      {back}
      <div className="adm-detail">
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="adm-card">
            <div className="adm-card-head">
              <h1 className="detail-h">הזמנה #{b.id}: <Link className="adm-link" href={itemHref(b.item_id)}>{b.item}</Link></h1>
              <span className="pills"><BookingPill s={b.status} />{b.dispute && <DisputePill />}</span>
            </div>
            <dl className="adm-dl">
              <dt>תאריכים</dt><dd>{dayLong(b.first_day)} עד {dayLong(b.last_day)}</dd>
              <dt>שוכר</dt><dd><Link className="adm-link" href={userHref(b.renter_id)}>{b.renter}</Link> · <a className="adm-link" href={`tel:+${b.renter_phone}`} dir="ltr">{phone(b.renter_phone)}</a> · <span dir="ltr">{b.renter_email}</span></dd>
              <dt>בעל הפריט</dt><dd><Link className="adm-link" href={userHref(b.owner_id)}>{b.owner}</Link> · <a className="adm-link" href={`tel:+${b.owner_phone}`} dir="ltr">{phone(b.owner_phone)}</a> · <span dir="ltr">{b.owner_email}</span></dd>
              <dt>כתובת איסוף</dt><dd>{b.pickup_address || '—'}</dd>
              {b.request_message && <><dt>הודעת הבקשה</dt><dd>״{b.request_message}״</dd></>}
              {cancelled && <><dt>ביטול</dt><dd>{cancelled}</dd></>}
            </dl>
          </section>

          <DisputeCard b={b} reports={data.reports} chatUntil={disputeChatUntil(data.reports)} photosShown={!!chat}
            onPhotos={() => { setAskChat(true); }} />

          <section className="adm-card">
            <h2 style={{ marginBottom: 12 }}>כסף<Help id="h-money">השוכר משלם את דמי השריון באתר (שלו ושל בעל הפריט), ואת השאר ישירות לבעל הפריט באיסוף. המע״מ כלול בדמי השריון.</Help></h2>
            <dl className="adm-dl">
              <dt>המחיר שקבע בעל הפריט</dt><dd>{ils(b.price)}</dd>
              <dt>השוכר משלם בסך הכול</dt><dd>{ils(b.deposit + b.pay_owner)}</dd>
              <dt>דמי שריון באתר</dt><dd>{ils(b.deposit)} <small className="muted">(מהשוכר {ils(b.renter_fee)} + מבעל הפריט {ils(b.owner_fee)}, מתוכם מע״מ {ils(b.vat)})</small></dd>
              <dt>ישירות לבעל הפריט באיסוף</dt><dd>{ils(b.pay_owner)}</dd>
            </dl>
            <h3 className="sub-h">תשלומים באתר</h3>
            {data.payments.length ? (
              <ul className="adm-feed">{data.payments.map(p => (
                <li key={p.id}><div className="row"><span className={`k ${p.kind === 'refund' ? 'k-ember' : 'k-mint'}`} aria-hidden="true"><Icon name="doc" /></span>
                  <span className="t"><b>{p.kind === 'refund' ? 'החזר' : 'חיוב'}{p.provider === 'test' ? ' · תשלום בדיקה (לא כסף אמיתי)' : ''}</b><small>{dateTime(p.created_at)} · {p.status === 'succeeded' ? 'הצליח' : p.status === 'failed' ? 'נכשל' : 'ממתין'}</small></span>
                  <span className="amt">{ils(p.amount)}</span>
                  {p.kind === 'refund' && p.status === 'pending' && <button type="button" className="adm-btn sm" onClick={() => setRefund(p)}>ההחזר בוצע</button>}</div></li>
              ))}</ul>
            ) : <p className="muted-s">עוד לא שולם דבר באתר.</p>}
          </section>

          <HandoverReports reports={data.reports} />

          <section className="adm-card">
            <div className="adm-card-head"><h2>צ&apos;אט ותמונות מהמסירה וההחזרה</h2>{!chat && <button type="button" className="adm-btn" onClick={() => setAskChat(true)}><Icon name="lock" />הצגה</button>}</div>
            {!chat ? <p className="muted-s">אלה תכתובות פרטיות, ולכן הן מוסתרות. ההצגה נרשמת ביומן הפעולות.</p> : (
              <>
                {chat.messages.length ? <ul className="adm-chat">{chat.messages.map(m => <li key={m.id}><small>{m.sender} · {dateTime(m.created_at)}</small><div>{m.body}</div></li>)}</ul> : <p className="adm-empty">אין הודעות</p>}
                <HandoverMedia media={chat.media} />
              </>
            )}
          </section>
        </div>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="adm-card">
            <h2 style={{ marginBottom: 10 }}>איפה ההזמנה עומדת</h2>
            <ol className="prog">{steps.map(([l, at]) => (
              <li key={l} className={at ? 'done' : ''}><i className="dot" aria-hidden="true" /><span>{l}</span><small>{at ? dateTime(at) : 'עוד לא'}</small></li>
            ))}</ol>
          </section>
          {isOpen(b.status) && (
            <section className="adm-card">
              <h2 style={{ marginBottom: 8 }}>ביטול בשם המערכת</h2>
              <p className="muted-s" style={{ margin: '0 0 12px' }}>למשל במחלוקת. שני הצדדים יקבלו מייל.</p>
              <button type="button" className="adm-btn danger" onClick={() => setCancel(true)}>ביטול ההזמנה</button>
            </section>
          )}
          <Notes type="booking" id={String(b.id)} initial={data.notes} />
          <section className="adm-card">
            <h2 style={{ marginBottom: 10 }}>היסטוריית ניהול</h2>
            {data.log.length ? <ul className="adm-feed">{data.log.map(l => <li key={l.id}><div className="row"><span className="t"><b>{ACTION_LABEL[l.action] ?? l.action}</b><small>{l.admin} · {dateTime(l.at)}{l.reason ? ` · ${l.reason}` : ''}</small></span></div></li>)}</ul>
              : <p className="muted-s">אין עדיין פעולות ניהול על ההזמנה.</p>}
          </section>
        </aside>
      </div>

      <AdminConfirm open={askChat} title="הצגת הצ'אט והתמונות" text="אלה תכתובות פרטיות בין שני משתמשים. בטוח/ה שרוצה לצפות? הצפייה נרשמת ביומן הפעולות." ok="הצגה" onClose={() => setAskChat(false)}
        onConfirm={async () => { setChat(await adminCall<ChatView>('bookingChat', { id: b.id }));
          requestAnimationFrame(() => document.getElementById('admPhotos')?.scrollIntoView({ block: 'start', behavior: 'smooth' })); }} />
      <AdminConfirm open={!!refund} title="ההחזר בוצע?" ok="כן, בוצע" onClose={() => setRefund(null)}
        text={`לסמן רק אחרי שהכסף (${refund ? ils(refund.amount) : ''}) באמת הוחזר לשוכר. הכפתור לא מעביר כסף, ואי אפשר לבטל את הסימון.`}
        onConfirm={async () => { await adminCall('refundDone', { id: refund!.id }); say('ההחזר סומן כבוצע'); invalidateAdmin(); reload(); }} />
      <AdminConfirm open={cancel} title={`ביטול הזמנה #${b.id}`} danger ok="ביטול ההזמנה" onClose={() => setCancel(false)}
        text="ההזמנה תבוטל ושני הצדדים יקבלו מייל. בחרו מי נחשב כמבטל:"
        extra={<div className="adm-field"><select value={side} onChange={e => setSide(e.target.value as 'renter' | 'owner')} aria-label="מי נחשב כמבטל">
          <option value="renter">השוכר (בלי נקודת אמינות)</option><option value="owner">בעל הפריט (נרשמת לו נקודת אמינות)</option></select></div>}
        onConfirm={async () => { await adminCall('bookingCancel', { id: b.id, side }); say('ההזמנה בוטלה'); invalidateAdmin(); reload(); }} />
      {flash}
    </>
  );
}
