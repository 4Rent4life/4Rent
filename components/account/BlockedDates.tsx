'use client';
// Inside "עריכת פריט": the dates I'm not available. Each stretch is blocked for renters at once
// (crossed out in the item's calendar); a stretch can be freed again with one tap.
import { useEffect, useState } from 'react';
import { isoDay, rangeLong } from '@/lib/booking';
import { addBlock, loadBlocks, removeBlock, type Block } from '@/lib/item-edit';
import type { DateRange } from '@/lib/store';
import { DatePicker } from '@/components/ui/DatePicker';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';

export function BlockedDates({ itemId }: { itemId: number }) {
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [pick, setPick] = useState<DateRange>({ start: null, end: null });
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const load = () => loadBlocks(itemId).then(setBlocks).catch(e => { setBlocks([]); setErr(errorText(e)); });
  useEffect(() => { setBlocks(null); setPick({ start: null, end: null }); setErr(''); load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [itemId]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true); setErr('');
    try { await job(); await load(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const block = () => pick.start && run(async () => {
    await addBlock(itemId, isoDay(pick.start!), isoDay(pick.end ?? pick.start!));
    setPick({ start: null, end: null });
  });

  return (
    <fieldset className="blocked">
      <legend>תאריכים שבהם הפריט לא זמין</legend>
      <p className="hint-sm">בתאריכים האלה אי אפשר לשלוח בקשה על הפריט. הזמנות שכבר אושרו לא משתנות.</p>
      {blocks && blocks.length > 0 && (
        <ul className="blocked-list">
          {blocks.map(b => (
            <li key={b.id}>
              <Icon name="lock" /><span>{rangeLong(b.first, b.last)}</span>
              <button type="button" className="link-btn" disabled={busy} onClick={() => run(() => removeBlock(b.id))}
                aria-label={`שחרור התאריכים ${rangeLong(b.first, b.last)}`}>שחרור</button>
            </li>
          ))}
        </ul>
      )}
      <div className="blocked-add">
        <span className="sr-only" id="blkLbl">תאריכים לחסימה</span>
        <DatePicker labelId="blkLbl" boxed value={pick} onChange={setPick} placeholder="בחירת תאריכים לחסימה" />
        <button type="button" className="btn-ghost sm" disabled={!pick.start || busy} aria-busy={busy} onClick={block}><Icon name="lock" />חסימה</button>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </fieldset>
  );
}
