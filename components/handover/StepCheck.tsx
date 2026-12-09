'use client';
// Step 2: the short checklist that confirms what was checked and documented. At the return the
// photos from the handover are shown first, to compare the item with how it left.
import { checklist, type Side, type Stage } from '@/lib/handover';
import { StartPhotos } from '@/components/booking/StartPhotos';
import { Tick } from './Tick';

export function StepCheck({ stage, side, noMedia, checks, setChecks, bookingId, uid, other }: {
  stage: Stage; side: Side; noMedia: boolean; checks: string[]; setChecks: (c: string[]) => void;
  bookingId: number; uid: string; other: string;
}) {
  const lines = checklist(stage, side, noMedia);
  const toggle = (k: string, on: boolean) => setChecks(on ? [...new Set([...checks, k])] : checks.filter(c => c !== k));
  return (
    <>
      <p className="hd-lead">{stage === 'pickup' ? 'סמנו כל שורה אחרי שבדקתם אותה יחד.' : 'סמנו כל שורה אחרי שבדקתם.'}</p>
      {stage === 'return' && <StartPhotos bookingId={bookingId} me={uid} other={other} title="ככה הפריט נראה במסירה" />}
      <div className="hd-ticks">
        {lines.map(l => <Tick key={l.key} checked={checks.includes(l.key)} onChange={v => toggle(l.key, v)} hint={l.hint}>{l.text}</Tick>)}
      </div>
    </>
  );
}
