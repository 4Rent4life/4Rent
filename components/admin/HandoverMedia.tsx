'use client';
// Admin booking page: the handover and return photos/videos, split by stage, each with what the
// users never see: who took it, the exact time it was taken, and where (coordinates, accuracy
// and a map link) as saved in booking_media. Shown only after "הצגה" (logged).
import type { ChatView } from '@/lib/admin-types';
import { MediaThumb } from '@/components/handover/MediaThumb';

type Media = ChatView['media'][number];
const STAGES: [Media['stage'], string][] = [['pickup', 'מסירה'], ['return', 'החזרה']];

const when = (iso: string) => new Date(iso).toLocaleString('he-IL', {
  timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function Facts({ m }: { m: Media }) {
  const place = m.lat !== null && m.lon !== null;
  return (
    <dl className="adm-mfacts">
      <dt>צילם/ה</dt><dd>{m.uploader}</dd>
      <dt>צולם</dt><dd>{m.taken_at ? when(m.taken_at) : 'לא נשמר'}</dd>
      <dt>הועלה</dt><dd>{when(m.created_at)}</dd>
      <dt>מיקום</dt>
      <dd>{place
        ? <><span dir="ltr">{m.lat!.toFixed(5)}, {m.lon!.toFixed(5)}</span>
            {' · '}<a href={`https://www.google.com/maps?q=${m.lat},${m.lon}`} target="_blank" rel="noopener noreferrer">במפה</a></>
        : 'לא נשמר (הטלפון לא אישר מיקום)'}</dd>
      {place && m.accuracy_m !== null && <><dt>דיוק</dt><dd>±{m.accuracy_m} מ׳</dd></>}
    </dl>
  );
}

const SIDES: [Media['side'], string][] = [['owner', 'בעל הפריט'], ['renter', 'השוכר']];

/** Start and end side by side, one row per side, so a change in the item is easy to spot. */
export function HandoverMedia({ media }: { media: Media[] }) {
  if (!media.length) return <p className="muted-s" id="admPhotos">אין תמונות או סרטונים מהמסירה וההחזרה.</p>;
  return (
    <section className="adm-compare" id="admPhotos" aria-label="תמונות מהמסירה ומההחזרה, להשוואה">
      {SIDES.map(([side, who]) => {
        const mine = media.filter(m => m.side === side);
        if (!mine.length) return null;
        return (
          <div key={side} className="adm-cmp-row">
            <h3>צילם/ה: {who}</h3>
            {STAGES.map(([stage, label]) => {
              const list = mine.filter(m => m.stage === stage);
              return (
                <div key={stage} className="adm-cmp-cell">
                  <h4>{label} · {list.length}</h4>
                  {list.length ? (
                    <ul className="adm-media">{list.map(m => (
                      <li key={m.id}>
                        <MediaThumb url={m.url} kind={m.type} name={`${m.type === 'image' ? 'תמונה' : 'סרטון'} מה${label}`} />
                        <Facts m={m} />
                      </li>
                    ))}</ul>
                  ) : <p className="muted-s">לא צולם</p>}
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}
