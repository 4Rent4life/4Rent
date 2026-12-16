'use client';
// The photos and videos both sides took when the rental started (stage 'pickup'), to look back
// at: beside the chat, in the return dialog and after the rental, so the two sides can compare
// the item with how it was handed over. Shows nothing when there are none.
import { useEffect, useState } from 'react';
import { MediaThumb } from '@/components/handover/MediaThumb';
import { loadHandoverMedia, type HandoverMedia } from '@/lib/handover-media';
import { checklist, loadReports, type Report, type Stage } from '@/lib/handover';
import { Icon } from '@/components/ui/Icon';

/** One labelled row of handover photos ("שלי" or the other side's name on each). */
export function PhotoRow({ list, me, other, title, label }: {
  list: HandoverMedia[]; me: string; other: string; title?: string; label: string;
}) {
  return (
    <section className="start-photos" aria-label={title || label}>
      {title && <h3>{title}</h3>}
      <ul className="pk-media">
        {list.map((m, i) => (
          <li key={m.id}>
            <MediaThumb url={m.url} kind={m.media_type} uploadedAt={m.created_at} name={`${m.media_type === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`} />
            <span className="pk-who">{m.uploader_id === me ? 'שלי' : other}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function StartPhotos({ bookingId, me, other, title = 'התמונות מתחילת ההשכרה' }: {
  bookingId: number; me: string; other: string; title?: string;
}) {
  const [list, setList] = useState<HandoverMedia[]>([]);
  useEffect(() => { loadHandoverMedia(bookingId, 'pickup').then(setList, () => setList([])); }, [bookingId]);
  if (!list.length) return null;
  return <PhotoRow list={list} me={me} other={other} title={title} label="התמונות מתחילת ההשכרה" />;
}

/** After the rental: everything both sides documented, at the start and at the end, to compare:
 *  photos, "chose not to photograph", the ticked checks, the notes, how the item came back and
 *  each side's answer. One block per stage (side by side when there is room); nothing at all
 *  when neither stage has anything. */
export function ComparePhotos({ bookingId, me, other }: { bookingId: number; me: string; other: string }) {
  const [reports, setReports] = useState<Report[]>([]);
  const [media, setMedia] = useState<Record<Stage, HandoverMedia[]>>({ pickup: [], return: [] });
  useEffect(() => {
    loadReports(bookingId).then(setReports, () => setReports([]));
    Promise.all([loadHandoverMedia(bookingId, 'pickup'), loadHandoverMedia(bookingId, 'return')])
      .then(([pickup, ret]) => setMedia({ pickup, return: ret }), () => setMedia({ pickup: [], return: [] }));
  }, [bookingId]);
  const has = (st: Stage) => reports.some(r => r.stage === st) || media[st].length > 0;
  const stages = (['pickup', 'return'] as Stage[]).filter(has);
  if (!stages.length) return null;
  const both = stages.length === 2;
  return (
    <details className="done-compare">
      <summary>{both ? 'התיעוד מתחילת ההשכרה ומסופה, להשוואה' : stages[0] === 'return' ? 'התיעוד מסוף ההשכרה' : 'התיעוד מתחילת ההשכרה, להשוואה'}</summary>
      <div className="dc-stages">
        {stages.map(st => (
          <section key={st} className="dc-stage" aria-label={st === 'pickup' ? 'בתחילת ההשכרה' : 'בסוף ההשכרה'}>
            {both && <h3>{st === 'pickup' ? 'בתחילת ההשכרה' : 'בסוף ההשכרה'}</h3>}
            {sidesOf(reports, media[st], st, me).map(x => (
              <SideBlock key={x.mine ? 'me' : 'them'} stage={st} r={x.r} media={x.media} mine={x.mine} other={other} />
            ))}
          </section>
        ))}
      </div>
    </details>
  );
}

/** The other side first, then me; a side with neither a report nor photos is left out. */
function sidesOf(reports: Report[], media: HandoverMedia[], stage: Stage, me: string) {
  return [false, true].map(mine => ({
    mine,
    r: reports.find(r => r.stage === stage && (r.user_id === me) === mine),
    media: media.filter(m => (m.uploader_id === me) === mine),
  })).filter(x => x.r || x.media.length);
}

const sentAt = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}.${d.getMonth() + 1} · ${d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`;
};

/** One side's documentation of one stage, read-only and compact. */
function SideBlock({ stage, r, media, mine, other }: { stage: Stage; r?: Report; media: HandoverMedia[]; mine: boolean; other: string }) {
  const who = mine ? 'התיעוד שלי' : `התיעוד של ${other}`;
  const checks = r ? checklist(stage, r.side, r.no_media).filter(l => r.checks.includes(l.key)) : [];
  const answer = !r?.answer ? null
    : r.answer === 'approved' ? { cls: 'ok', icon: 'check', text: mine ? `${other} אישר/ה` : 'אישרתי' }
    : r.answer === 'disputed' ? { cls: 'warn', icon: 'eye', text: mine ? `${other} לא מסכים/ה` : 'כתבתי שאני לא מסכים/ה' }
    : { cls: 'muted', icon: 'clock', text: 'לא התקבלה תשובה תוך 24 שעות' };
  return (
    <div className="dc-side">
      <p className="dc-who"><b>{who}</b>{r && <small>{sentAt(r.submitted_at)}</small>}</p>
      {r?.outcome && <p className={`hd-outcome ${r.outcome}`}><Icon name={r.outcome === 'ok' ? 'check' : 'eye'} />{r.outcome === 'ok' ? 'הפריט חזר תקין' : 'הפריט חזר עם הערה או פער'}</p>}
      {media.length > 0 && (
        <ul className="pk-media" aria-label="הצילומים">
          {media.map((m, i) => (
            <li key={m.id}><MediaThumb url={m.url} kind={m.media_type} uploadedAt={m.created_at} name={`${m.media_type === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`} /></li>
          ))}
        </ul>
      )}
      {r?.no_media && <p className="hd-note warn"><Icon name="eye" />{mine ? 'בחרתי לא לצלם' : `${other} בחר/ה לא לצלם`}</p>}
      {checks.length > 0 && <ul className="hd-done">{checks.map(l => <li key={l.key}><Icon name="check" />{l.text}</li>)}</ul>}
      {r?.note && <blockquote className="hd-quote"><Icon name="doc" />{r.note}</blockquote>}
      {answer && <p className={`hd-answer ${answer.cls}`}><Icon name={answer.icon} />{answer.text}</p>}
      {r?.answer === 'disputed' && r.answer_note && <blockquote className="hd-quote warn">{r.answer_note}</blockquote>}
    </div>
  );
}
