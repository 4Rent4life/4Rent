'use client';
// The rental terms card (three short lines and 4Rent's role in small print). With onAccept it
// carries the "I agree" checkbox: the renter ticks it with the request, the owner with the
// approval. Without it, it is a reminder (the last step of the handover documentation).
import { useId } from 'react';
import { TERMS, TERMS_NOTE } from '@/lib/handover';
import { Icon } from '@/components/ui/Icon';
import { Tick } from './Tick';

export function TermsCard({ accepted, onAccept, compact }: { accepted?: boolean; onAccept?: (v: boolean) => void; compact?: boolean }) {
  const id = useId();
  return (
    <section className={`terms-card${compact ? ' compact' : ''}`} aria-labelledby={id}>
      <h3 id={id}><Icon name="shield" />תנאי ההשכרה</h3>
      <dl>
        {TERMS.map(t => <div key={t.title}><dt>{t.title}</dt><dd>{t.text}</dd></div>)}
      </dl>
      <p className="terms-note">{TERMS_NOTE}</p>
      {onAccept && <Tick checked={!!accepted} onChange={onAccept}>קראתי ואני מסכים/ה לתנאי ההשכרה</Tick>}
    </section>
  );
}
