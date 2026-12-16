'use client';
// Admin booking page: what each side sent at the handover and the return (migration 24): when,
// the note, how the owner says the item came back, and the other side's answer. Both views
// are shown side by side; 4Rent does not decide between them. The photos are in the private
// chat-and-photos card.
import type { HandoverReportRow } from '@/lib/admin-types';

const SIDE = { owner: 'בעל הפריט', renter: 'השוכר' };
const ANSWER = { approved: 'אושר', disputed: 'הצד השני לא מסכים', no_answer: 'לא נענה תוך 24 שעות' };
const at = (iso: string) => new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });

export function HandoverReports({ reports }: { reports: HandoverReportRow[] }) {
  return (
    <section className="adm-card">
      <h2 style={{ marginBottom: 12 }}>תיעוד מסירה והחזרה</h2>
      {!reports.length ? <p className="muted-s">עוד לא נשלח תיעוד.</p> : (
        <ul className="adm-feed">{reports.map(r => (
          <li key={r.stage + r.side}><div className="row" style={{ display: 'block' }}>
            <b>{r.stage === 'pickup' ? 'מסירה' : 'החזרה'} · {SIDE[r.side]}</b> <small className="muted">נשלח {at(r.submitted_at)}</small>
            {r.outcome && <div>{r.outcome === 'ok' ? 'הפריט חזר תקין' : 'הפריט חזר עם הערה או פער'}</div>}
            {r.no_media && <div>בחר/ה לא לצלם</div>}
            {r.note && <div>״{r.note}״</div>}
            <div><small>{r.answer ? `${ANSWER[r.answer]}${r.answered_at ? ` · ${at(r.answered_at)}` : ''}` : 'מחכה לתשובת הצד השני'}</small></div>
            {r.answer_note && <div>תשובה: ״{r.answer_note}״</div>}
          </div></li>
        ))}</ul>
      )}
    </section>
  );
}
