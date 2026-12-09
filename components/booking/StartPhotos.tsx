'use client';
// The photos and videos both sides took when the rental started (stage 'pickup'), to look back
// at: beside the chat, in the return dialog and after the rental, so the two sides can compare
// the item with how it was handed over. Shows nothing when there are none.
import { useEffect, useState } from 'react';
import { MediaThumb } from '@/components/handover/MediaThumb';
import { loadHandoverMedia, type HandoverMedia } from '@/lib/handover-media';

export function StartPhotos({ bookingId, me, other, title = 'התמונות מתחילת ההשכרה' }: {
  bookingId: number; me: string; other: string; title?: string;
}) {
  const [list, setList] = useState<HandoverMedia[]>([]);
  useEffect(() => { loadHandoverMedia(bookingId, 'pickup').then(setList, () => setList([])); }, [bookingId]);
  if (!list.length) return null;
  return (
    <section className="start-photos" aria-label={title || 'התמונות מתחילת ההשכרה'}>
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
