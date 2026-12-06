'use client';
// Admin booking page: the handover and return photos/videos, split by stage, each with what the
// users never see: who took it, the exact time it was taken, and where (coordinates, accuracy
// and a map link) as saved in booking_media. Shown only after "הצגה" (logged).
import type { ChatView } from '@/lib/admin-types';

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

export function HandoverMedia({ media }: { media: Media[] }) {
  if (!media.length) return <p className="muted-s">אין תמונות או סרטונים מהמסירה וההחזרה.</p>;
  return (
    <>
      {STAGES.map(([stage, label]) => {
        const list = media.filter(m => m.stage === stage);
        if (!list.length) return null;
        return (
          <section key={stage} className="adm-mstage">
            <h3>{label} · {list.length}</h3>
            <ul className="adm-media">{list.map(m => (
              <li key={m.id}>
                <a href={m.url} target="_blank" rel="noopener noreferrer" aria-label={`${m.type === 'image' ? 'תמונה' : 'סרטון'} מה${label}, פתיחה בגודל מלא`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {m.type === 'image' ? <img src={m.url} alt="" /> : <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" />}
                </a>
                <Facts m={m} />
              </li>
            ))}</ul>
          </section>
        );
      })}
    </>
  );
}
