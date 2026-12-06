'use client';
// The photos and videos both sides took when the rental started (stage 'pickup'), to look back
// at: beside the chat, in the return dialog and after the rental, so the two sides can compare
// the item with how it was handed over. Shows nothing when there are none.
import { useEffect, useState } from 'react';
import { loadHandoverMedia, type HandoverMedia } from '@/lib/handover-media';
import { stampShort, stampText } from '@/lib/live-photo';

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
            <a href={m.url} target="_blank" rel="noopener noreferrer" aria-label={`${m.media_type === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}, פתיחה בגודל מלא`}>
              {m.media_type === 'image'
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={m.url} alt="" loading="lazy" />
                : <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" />}
            </a>
            <span className="pk-who">{m.uploader_id === me ? 'שלי' : other}</span>
            {m.taken_at && <span className="pk-stamp" title={stampText({ taken_at: m.taken_at, lat: m.lat, lon: m.lon })}>{stampShort({ taken_at: m.taken_at, lat: m.lat, lon: m.lon })}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
