'use client';
// My handover (or return) documentation, one step per screen: photos → checklist → note → send.
// A progress bar on top, one main button at the bottom. What I filled in is kept on this
// phone (localStorage) until the stage is over, so a reload, a lost signal or "change what I
// sent" never loses it.
import { useEffect, useRef, useState } from 'react';
import type { BookingRow } from '@/lib/booking';
import { checklist, submitReport, type Side, type Stage } from '@/lib/handover';
import { removeHandoverMedia, type HandoverMedia } from '@/lib/handover-media';
import { errorText } from '@/lib/errors';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import type { GridShot } from './ShotGrid';
import { StepCheck } from './StepCheck';
import { StepNote } from './StepNote';
import { StepPhotos } from './StepPhotos';
import { StepSend } from './StepSend';
import { useShots } from './useShots';

const STEPS = ['צילום', 'בדיקה', 'הערות', 'שליחה'];
type Draft = { step: number; checks: string[]; note: string; noMedia: boolean; outcome: 'ok' | 'issue' | null };
const EMPTY: Draft = { step: 0, checks: [], note: '', noMedia: false, outcome: null };
export const draftKey = (id: number, stage: Stage) => `4rent:handover:${id}:${stage}`;

export function Wizard({ b, stage, uid, other, media, reload, demo }: {
  b: BookingRow; stage: Stage; uid: string; other: string; media: HandoverMedia[]; reload: () => void; demo?: boolean;
}) {
  const s = useStore();
  const side: Side = b.role;
  const [d, setD] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const head = useRef<HTMLHeadingElement>(null), first = useRef(true);
  const shots = useShots(b.id, stage, uid, reload, demo);

  useEffect(() => { try { setD({ ...EMPTY, ...JSON.parse(localStorage.getItem(draftKey(b.id, stage)) ?? '{}') }); } catch { /* fresh start */ } }, [b.id, stage]);
  const set = (p: Partial<Draft>) => setD(cur => { const n = { ...cur, ...p }; localStorage.setItem(draftKey(b.id, stage), JSON.stringify(n)); return n; });
  // a new step: its title gets the focus (screen readers announce it) and comes into view
  useEffect(() => { if (first.current) { first.current = false; return; } head.current?.focus(); head.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [d.step]);

  const grid: GridShot[] = [
    ...media.map(m => ({ key: `m${m.id}`, url: m.url, kind: m.media_type, stamp: m.taken_at ? { taken_at: m.taken_at, lat: m.lat, lon: m.lon } : null, state: 'up' as const,
      onRemove: demo ? undefined : () => removeHandoverMedia(m).then(reload, e => setErr(errorText(e))) })),
    ...shots.local.map(l => ({ key: `l${l.id}`, url: l.url, kind: l.kind, stamp: l.stamp, state: l.error ? 'err' as const : 'wait' as const,
      error: l.error, onRemove: () => shots.remove(l.id) })),
  ];
  const ok = grid.filter(g => g.state !== 'err');
  const photos = ok.filter(g => g.kind === 'image').length, videos = ok.filter(g => g.kind === 'video').length;
  const waiting = shots.local.filter(l => !l.error).length, refused = shots.local.length - waiting;
  const noMedia = d.noMedia && !ok.length;
  const lines = checklist(stage, side, noMedia);
  const canGo = [ok.length > 0 || noMedia, lines.every(l => d.checks.includes(l.key)),
    !(stage === 'return' && side === 'owner') || (d.outcome === 'ok' || (d.outcome === 'issue' && d.note.trim().length >= 3)), true];
  const why = ['צלמו לפחות תמונה אחת, או סמנו שבחרתם לא לצלם', 'סמנו את כל השורות', d.outcome ? 'כתבו מה ההערה' : 'בחרו איך הפריט חזר', ''];

  const send = async () => {
    if (demo) { s.toast('זו תצוגה לדוגמה'); return; }
    setBusy(true); setErr('');
    try {
      await submitReport(b.id, stage, { checks: d.checks, note: d.note.trim(), noMedia, outcome: stage === 'return' && side === 'owner' ? d.outcome : null });
      s.toast(`התיעוד נשלח ל${other}`); reload(); s.refreshInbox();
    } catch (e) { setErr(errorText(e, 'לא הצלחנו לשלוח. נסו שוב.')); }
    finally { setBusy(false); }
  };

  return (
    <section className="hd-wiz" aria-labelledby="hdStepTitle">
      <ol className="hd-progress" aria-label={`שלב ${d.step + 1} מתוך ${STEPS.length}`}>
        {STEPS.map((t, i) => <li key={t} className={i < d.step ? 'done' : i === d.step ? 'now' : ''} aria-current={i === d.step ? 'step' : undefined}>
          <span aria-hidden="true">{i < d.step ? <Icon name="check" /> : i + 1}</span>{t}</li>)}
      </ol>
      <h2 id="hdStepTitle" ref={head} tabIndex={-1}>
        <small>שלב {d.step + 1} מתוך {STEPS.length}</small>
        {[stage === 'pickup' ? 'מצלמים את הפריט' : 'מצלמים את הפריט שחזר', 'בודקים יחד', stage === 'return' && side === 'owner' ? 'איך הפריט חזר?' : 'רוצה להוסיף הערה?', 'שולחים את התיעוד'][d.step]}
      </h2>
      {d.step === 0 && <StepPhotos stage={stage} shots={grid} waiting={waiting} noMedia={noMedia} setNoMedia={v => set({ noMedia: v })}
        onSave={n => shots.add(n).catch(() => setErr('לא הצלחנו לשמור את הצילום בטלפון. בדקו שיש מקום פנוי ונסו שוב.'))} />}
      {d.step === 1 && <StepCheck stage={stage} side={side} noMedia={noMedia} checks={d.checks} setChecks={c => set({ checks: c })} bookingId={b.id} uid={uid} other={other} />}
      {d.step === 2 && <StepNote stage={stage} side={side} note={d.note} setNote={v => set({ note: v })} outcome={d.outcome} setOutcome={v => set({ outcome: v })} other={other} />}
      {d.step === 3 && <StepSend stage={stage} side={side} photos={photos} videos={videos} noMedia={noMedia} checks={d.checks} note={d.note}
        outcome={stage === 'return' && side === 'owner' ? d.outcome : null} waiting={waiting} refused={refused} other={other} />}
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      {refused > 0 && d.step === 0 && <button type="button" className="link-btn" onClick={shots.retry}>לנסות להעלות שוב</button>}

      <div className="hd-nav">
        {d.step < 3
          ? <button type="button" className="btn-primary hd-btn" disabled={!canGo[d.step]} onClick={() => set({ step: d.step + 1 })} aria-describedby={canGo[d.step] ? undefined : 'hdWhy'}>
              המשך<Icon name="chev-l" /></button>
          : <button type="button" className="btn-primary hd-btn" disabled={busy || waiting > 0 || refused > 0} aria-busy={busy} onClick={send}>
              <Icon name="send" />{busy ? 'שולחים…' : `שליחת התיעוד ל${other}`}</button>}
        {!canGo[d.step] && <p className="hd-why" id="hdWhy">{why[d.step]}</p>}
        {d.step > 0 && <button type="button" className="btn-ghost hd-btn back" onClick={() => set({ step: d.step - 1 })}><Icon name="chev-r" />חזרה</button>}
      </div>
    </section>
  );
}
