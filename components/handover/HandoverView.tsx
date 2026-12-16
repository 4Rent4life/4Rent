'use client';
// The handover page from data: before the pickup day a "not yet" screen; on the pickup day my
// documentation (Wizard) or what I sent, and the other side's; while the item is out the
// return documentation (started with one button), the direct payment marks and the handover
// record; after the rental, both records. demo = the dev preview with sample data.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { rangeLong, type BookingRow } from '@/lib/booking';
import { autoAt, type Report, type Stage } from '@/lib/handover';
import type { HandoverMedia } from '@/lib/handover-media';
import { Icon } from '@/components/ui/Icon';
import { PayCard, type PayMarks } from '@/components/booking/PayCard';
import { ReportCard } from './ReportCard';
import { Wizard, draftKey } from './Wizard';

export type HandoverData = { reports: Report[]; media: Record<Stage, HandoverMedia[]>; marks: PayMarks | null };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

export function HandoverView({ b, data, uid, err, load, demo }: {
  b: BookingRow; data: HandoverData; uid: string; err: string; load: () => void; demo?: boolean;
}) {
  const other = b.other_first_name || (b.role === 'owner' ? 'השוכר' : 'בעל הפריט');
  const [startReturn, setStartReturn] = useState(false);
  const pickupOpen = b.status === 'paid' && b.first_day.slice(0, 10) <= today();
  // a finished stage: forget what was typed for it on this phone
  useEffect(() => {
    if (b.status !== 'paid') localStorage.removeItem(draftKey(b.id, 'pickup'));
    if (b.status !== 'picked_up' && b.status !== 'paid') localStorage.removeItem(draftKey(b.id, 'return'));
  }, [b.id, b.status]);

  const back = <Link href={`/bookings/${b.id}`} className="link-btn">חזרה להזמנה ולצ&apos;אט</Link>;
  const screen = (icon: string, title: string, text: string) => (
    <main id="main" className="wrap bk-page hd-screen"><div className="bk-empty">
      <span className="bk-empty-ic"><Icon name={icon} /></span><h1>{title}</h1><p>{text}</p>{back}
    </div></main>
  );
  if (b.status === 'requested' || b.status === 'approved') return screen('camera', 'עוד לא הגיע הזמן', 'תיעוד המסירה נפתח ביום האיסוף, אחרי שריון הפריט.');
  if (b.status === 'paid' && !pickupOpen) return screen('cal', 'נתראה ביום האיסוף', `העמוד ייפתח ב${rangeLong(b.first_day, b.first_day)}. כדאי להיכנס אליו כבר בבית: גם בלי קליטה במקום המסירה, הצילומים יישמרו בטלפון ויעלו אחר כך.`);
  if (!['paid', 'picked_up', 'completed'].includes(b.status)) return screen('x', 'ההזמנה לא פעילה', 'ההזמנה בוטלה, אז אין כאן מה לתעד.');

  const stageBlock = (stage: Stage, open: boolean) => {
    const mineR = data.reports.find(r => r.stage === stage && r.user_id === uid);
    const theirR = data.reports.find(r => r.stage === stage && r.user_id !== uid);
    const media = data.media[stage];
    const auto = autoAt(data.reports, stage);
    return (
      <>
        {mineR
          ? <ReportCard bookingId={b.id} stage={stage} r={mineR} media={media.filter(m => m.uploader_id === uid)} mine name={other} other={other} open={open} reload={load} demo={demo} />
          : open ? <Wizard b={b} stage={stage} uid={uid} other={other} media={media.filter(m => m.uploader_id === uid)} reload={load} demo={demo} />
          : <p className="hd-note muted"><Icon name="clock" />לא שלחת תיעוד בשלב הזה.</p>}
        {theirR
          ? <ReportCard bookingId={b.id} stage={stage} r={theirR} media={media.filter(m => m.uploader_id !== uid)} mine={false} name={other} other={other} open={open} reload={load} demo={demo} />
          : <p className={`hd-note ${open ? 'wait' : 'muted'}`}><Icon name="clock" />
              {open ? `מחכים ש${other} ישלח/תשלח את התיעוד שלו/ה מהטלפון שלו/ה.` : `${other} לא שלח/ה תיעוד בשלב הזה.`}
              {open && auto && mineR && stage === 'return' && ` אם לא יגיע עד ${auto.toLocaleString('he-IL', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' })}, ההחזרה תירשם לפי התיעוד שלך.`}
            </p>}
      </>
    );
  };
  const returnStarted = startReturn || data.reports.some(r => r.stage === 'return') || data.media.return.some(m => m.uploader_id === uid);

  return (
    <main id="main" className="wrap hd-page">
      <nav className="crumbs" aria-label="מיקום בעמוד">
        <Link href="/account/bookings">ההשכרות שלי</Link><Icon name="chev-l" />
        <Link href={`/bookings/${b.id}`}>{b.item_title}</Link><Icon name="chev-l" /><span aria-current="page">מסירה והחזרה</span>
      </nav>
      <header className="hd-head">
        <h1>{b.status === 'paid' ? 'תיעוד המסירה' : b.status === 'picked_up' ? (returnStarted ? 'תיעוד ההחזרה' : `הפריט אצל ${b.role === 'renter' ? 'ך' : other}`) : 'ההשכרה הסתיימה'}</h1>
        <p>{b.item_title} · {rangeLong(b.first_day, b.last_day)}</p>
      </header>
      {err && <p className="form-alert" role="alert"><Icon name="x" />{err}</p>}
      {b.status === 'paid' && !data.reports.some(r => r.user_id === uid) && (
        <p className="hd-intro"><Icon name="checks" />כל אחד מכם מתעד בטלפון שלו: 4 שלבים קצרים, בערך שתי דקות. בסוף כל צד מאשר את מה שהשני שלח, ואז המסירה נרשמת.</p>
      )}
      {b.status === 'paid' && stageBlock('pickup', true)}

      {b.status === 'picked_up' && (returnStarted ? stageBlock('return', true) : (
        <section className="hd-gate">
          <h2>כשהפריט חוזר</h2>
          <p>בזמן ההחזרה מתעדים שוב, באותה דרך: צילום, בדיקה קצרה, הערות ושליחה. {b.role === 'owner' ? 'בסוף בוחרים אם הפריט חזר תקין או עם הערה.' : ''}</p>
          <button type="button" className="btn-primary hd-btn" onClick={() => setStartReturn(true)}><Icon name="camera" />להתחיל את תיעוד ההחזרה</button>
        </section>
      ))}
      {(b.status === 'picked_up' || b.status === 'completed') && <PayCard b={b} other={other} marks={data.marks} onDone={load} back={back} demo={demo} />}
      {b.status === 'completed' && (
        <details className="hd-record" open><summary>תיעוד ההחזרה</summary>{stageBlock('return', false)}</details>
      )}
      {b.status !== 'paid' && (
        <details className="hd-record"><summary>תיעוד המסירה</summary>{stageBlock('pickup', false)}</details>
      )}
    </main>
  );
}
