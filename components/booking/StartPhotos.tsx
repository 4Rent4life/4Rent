'use client';
// The photos and videos both sides took when the rental started (stage 'pickup'), to look back
// at: beside the chat, in the return dialog and after the rental, so the two sides can compare
// the item with how it was handed over. Shows nothing when there are none.
import { useEffect, useState } from 'react';
import { MediaThumb } from '@/components/handover/MediaThumb';
import { loadHandoverMedia, type HandoverMedia } from '@/lib/handover-media';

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

/** After the rental: the start photos and, when there are any, the photos from the return, one
 *  labelled row each, folded under the rating. Nothing at all when neither stage has photos. */
export function ComparePhotos({ bookingId, me, other }: { bookingId: number; me: string; other: string }) {
  const [start, setStart] = useState<HandoverMedia[]>([]);
  const [end, setEnd] = useState<HandoverMedia[]>([]);
  useEffect(() => {
    loadHandoverMedia(bookingId, 'pickup').then(setStart, () => setStart([]));
    loadHandoverMedia(bookingId, 'return').then(setEnd, () => setEnd([]));
  }, [bookingId]);
  if (!start.length && !end.length) return null;
  const both = start.length > 0 && end.length > 0;
  return (
    <details className="done-compare">
      <summary>{both ? 'התמונות מתחילת ההשכרה ומסופה, להשוואה' : end.length ? 'התמונות מסוף ההשכרה' : 'התמונות מתחילת ההשכרה, להשוואה'}</summary>
      <div className="dc-rows">
        {start.length > 0 && <PhotoRow list={start} me={me} other={other} title={both ? 'בתחילת ההשכרה' : ''} label="התמונות מתחילת ההשכרה" />}
        {end.length > 0 && <PhotoRow list={end} me={me} other={other} title={both ? 'בסוף ההשכרה' : ''} label="התמונות מסוף ההשכרה" />}
      </div>
    </details>
  );
}
