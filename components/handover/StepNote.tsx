'use client';
// Step 3: an optional note the other side will see and approve. At the return the owner first
// says how the item came back: fine, or with a remark (then the note says what).
import type { Side, Stage } from '@/lib/handover';
import { Icon } from '@/components/ui/Icon';

export function StepNote({ stage, side, note, setNote, outcome, setOutcome, other }: {
  stage: Stage; side: Side; note: string; setNote: (v: string) => void;
  outcome: 'ok' | 'issue' | null; setOutcome: (v: 'ok' | 'issue') => void; other: string;
}) {
  const ask = stage === 'return' && side === 'owner';
  const need = ask && outcome === 'issue';
  return (
    <>
      {ask && (
        <fieldset className="hd-choice">
          <legend className="sr-only">איך הפריט חזר?</legend>
          <label className={outcome === 'ok' ? 'on' : ''}>
            <input type="radio" name="outcome" checked={outcome === 'ok'} onChange={() => setOutcome('ok')} />
            <Icon name="check" /><span><b>חזר תקין</b><small>כמו שנמסר, עם בלאי רגיל בלבד</small></span>
          </label>
          <label className={outcome === 'issue' ? 'on warn' : ''}>
            <input type="radio" name="outcome" checked={outcome === 'issue'} onChange={() => setOutcome('issue')} />
            <Icon name="eye" /><span><b>חזר עם הערה או פער</b><small>משהו חסר, נשבר או לא עובד</small></span>
          </label>
        </fieldset>
      )}
      <div className="f">
        <label htmlFor="hdNote">{need ? 'מה ההערה או הפער?' : 'הערות'} {!need && <span className="opt">(לא חובה)</span>}</label>
        <textarea id="hdNote" rows={4} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} aria-describedby="hdNoteHint"
          placeholder={stage === 'pickup' ? 'למשל: שריטה קטנה בצד ימין, כבר הייתה' : need ? 'למשל: חסר הנרתיק, ויש סדק בכיסוי' : 'למשל: הוחזר נקי, הכל במקום'} />
        <p className="hint-sm" id="hdNoteHint">{other} יראה/תראה את ההערה ויתבקש/תתבקש לאשר אותה.</p>
      </div>
    </>
  );
}
