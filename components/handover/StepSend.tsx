'use client';
// Step 4: what is about to be sent, a reminder of the rental terms, and what happens next.
// Sending waits until every photo has left the phone.
import { checklist, type Side, type Stage } from '@/lib/handover';
import { Icon } from '@/components/ui/Icon';
import { TermsCard } from './TermsCard';

export function StepSend({ stage, side, photos, videos, noMedia, checks, note, outcome, waiting, refused, other }: {
  stage: Stage; side: Side; photos: number; videos: number; noMedia: boolean; checks: string[]; note: string;
  outcome: 'ok' | 'issue' | null; waiting: number; refused: number; other: string;
}) {
  const lines = checklist(stage, side, noMedia);
  return (
    <>
      <ul className="hd-sum">
        <li className={noMedia ? 'warn' : ''}><Icon name={noMedia ? 'eye' : 'camera'} />
          {noMedia ? 'בחרת לא לצלם' : `${photos} ${photos === 1 ? 'תמונה' : 'תמונות'}${videos ? ' וסרטון' : ''}`}</li>
        <li><Icon name="checks" />{lines.filter(l => checks.includes(l.key)).length} מתוך {lines.length} שורות נבדקו</li>
        {outcome && <li className={outcome === 'issue' ? 'warn' : ''}><Icon name={outcome === 'ok' ? 'check' : 'eye'} />{outcome === 'ok' ? 'הפריט חזר תקין' : 'הפריט חזר עם הערה'}</li>}
        <li><Icon name="doc" />{note.trim() ? <q>{note.trim()}</q> : 'בלי הערות'}</li>
      </ul>
      {waiting > 0 && <p className="hd-note" role="status"><Icon name="offline" />מחכים ש{waiting === 1 ? 'צילום אחד יעלה' : `-${waiting} צילומים יעלו`} מהטלפון. ברגע שתהיה קליטה {waiting === 1 ? 'הוא יעלה' : 'הם יעלו'} לבד, ואז אפשר לשלוח.</p>}
      {refused > 0 && <p className="hd-note err" role="alert"><Icon name="x" />יש צילום שלא עלה. חזרו לשלב הצילום כדי לנסות שוב או למחוק אותו.</p>}
      <p className="hd-next">אחרי השליחה {other} יעבור/תעבור על התיעוד ויאשר/תאשר אותו. אם אין תשובה תוך 24 שעות, {stage === 'pickup' ? 'המסירה' : 'ההחזרה'} נרשמת לפי התיעוד שנשלח.</p>
      <TermsCard compact />
    </>
  );
}
