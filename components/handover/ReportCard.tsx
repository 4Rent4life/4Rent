'use client';
// A sent report: its photos, the checklist, the note and (at the return) how the owner says
// the item came back. On the other side's report I answer: approve with one tap, or at the
// return "I don't agree" with a short note. On my own report I see their answer, and while the
// stage is open I can take it back to change it.
import { useState } from 'react';
import { answerReport, checklist, reopenReport, type Report, type Stage } from '@/lib/handover';
import { tellDispute } from '@/lib/bookings-client';
import { DISPUTE_CHAT_DAYS } from '@/lib/booking';
import type { HandoverMedia } from '@/lib/handover-media';
import { errorText } from '@/lib/errors';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { ShotGrid } from './ShotGrid';

const when = (iso: string) => new Date(iso).toLocaleString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });

export function ReportCard({ bookingId, stage, r, media, mine, name, other, open, reload, demo }: {
  bookingId: number; stage: Stage; r: Report; media: HandoverMedia[]; mine: boolean;
  name: string; other: string; open: boolean; reload: () => void; demo?: boolean;
}) {
  const s = useStore();
  const [disagree, setDisagree] = useState(false), [text, setText] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const run = async (f: () => Promise<void>, done: string) => {
    if (demo) { s.toast('זו תצוגה לדוגמה'); return; }
    setBusy(true); setErr('');
    try { await f(); s.toast(done); reload(); s.refreshInbox(); } catch (e) { setErr(errorText(e, 'התשובה לא נשמרה, כנראה בגלל חיבור לא יציב. בדקו את החיבור ונסו שוב.')); }
    finally { setBusy(false); }
  };
  const lines = checklist(stage, r.side, r.no_media);
  const answer = r.answer === 'approved' ? { cls: 'ok', icon: 'check', text: mine ? `${other} אישר/ה את התיעוד שלך` : 'אישרת את התיעוד' }
    : r.answer === 'disputed' ? { cls: 'warn', icon: 'eye', text: mine ? `${other} לא מסכים/ה` : 'כתבת שאינך מסכים/ה' }
    : r.answer === 'no_answer' ? { cls: 'muted', icon: 'clock', text: 'לא התקבלה תשובה תוך 24 שעות' }
    : mine ? { cls: 'wait', icon: 'clock', text: `מחכים ש${other} יעבור/תעבור על התיעוד` } : null;

  return (
    <section className={`hd-report${mine ? ' mine' : ''}`} aria-label={mine ? 'התיעוד ששלחת' : `התיעוד של ${name}`}>
      <h3>{mine ? 'התיעוד ששלחת' : `התיעוד של ${name}`}<small>נשלח {when(r.submitted_at)}</small></h3>
      {r.outcome && <p className={`hd-outcome ${r.outcome}`}><Icon name={r.outcome === 'ok' ? 'check' : 'eye'} />{r.outcome === 'ok' ? 'הפריט חזר תקין' : 'הפריט חזר עם הערה או פער'}</p>}
      {r.no_media
        ? <p className="hd-note warn"><Icon name="eye" />{mine ? 'בחרת לא לצלם' : `${name} בחר/ה לא לצלם`}</p>
        : <ShotGrid label="הצילומים" shots={media.map(m => ({ key: `m${m.id}`, url: m.url, kind: m.media_type, state: 'up', uploadedAt: m.created_at }))} />}
      <ul className="hd-done">{lines.filter(l => r.checks.includes(l.key)).map(l => <li key={l.key}><Icon name="check" />{l.text}</li>)}</ul>
      {r.note && <blockquote className="hd-quote"><Icon name="doc" />{r.note}</blockquote>}

      {answer && <p className={`hd-answer ${answer.cls}`}><Icon name={answer.icon} />{answer.text}</p>}
      {r.answer === 'disputed' && r.answer_note && <blockquote className="hd-quote warn">{r.answer_note}</blockquote>}

      {!mine && !r.answer && open && (disagree ? (
        <div className="f hd-disagree">
          <label htmlFor="hdDis">במה את/ה לא מסכים/ה?</label>
          <textarea id="hdDis" rows={3} maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder="למשל: הנרתיק הוחזר בתוך התיק" />
          <p className="hint-sm">שתי הגרסאות נשמרות זו לצד זו, והצוות של 4Rent מקבל על זה הודעה. 4Rent לא מכריעה ביניכם: הצ&apos;אט נשאר פתוח עוד {DISPUTE_CHAT_DAYS} ימים כדי שתסכמו את זה ביניכם.</p>
          <div className="hd-row">
            <button type="button" className="btn-primary hd-btn" disabled={busy || text.trim().length < 3} onClick={() => run(async () => { await answerReport(bookingId, stage, 'disputed', text); void tellDispute(bookingId); }, 'התשובה נשמרה')}>שליחת התשובה</button>
            <button type="button" className="btn-ghost hd-btn" disabled={busy} onClick={() => setDisagree(false)}>חזרה</button>
          </div>
        </div>
      ) : (
        <div className="hd-row">
          <button type="button" className="btn-primary hd-btn" disabled={busy} aria-busy={busy} onClick={() => run(() => answerReport(bookingId, stage, 'approved'), 'אישרת את התיעוד')}>
            <Icon name="check" />{r.note ? 'מאשר/ת את התיעוד וההערה' : 'מאשר/ת את התיעוד'}</button>
          {stage === 'return' && <button type="button" className="btn-ghost hd-btn" disabled={busy} onClick={() => setDisagree(true)}>לא מסכים/ה</button>}
        </div>
      ))}
      {!mine && !r.answer && open && stage === 'pickup' && <p className="hint-sm">משהו לא מדויק? כתבו ל{name} בצ&apos;אט, או הוסיפו את זה להערות בתיעוד שלכם.</p>}
      {mine && open && (
        <button type="button" className="link-btn" disabled={busy} onClick={() => run(() => reopenReport(bookingId, stage), 'אפשר לשנות ולשלוח שוב')}>לשנות את מה ששלחתי</button>
      )}
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
    </section>
  );
}
