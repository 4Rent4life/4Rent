'use client';
// A grid of handover photos and videos: uploaded ones, and mine that still wait on the phone
// (marked "בטלפון") or were refused (with the reason). Each opens full size; mine can be deleted
// until the report is sent. Every file shows when and where it was taken.
import { stampShort, stampText } from '@/lib/live-photo';
import { Icon } from '@/components/ui/Icon';

export type GridShot = {
  key: string; url: string; kind: 'image' | 'video';
  stamp: { taken_at: string; lat: number | null; lon: number | null } | null;
  state: 'up' | 'wait' | 'err'; error?: string; who?: string; onRemove?: () => void;
};

export function ShotGrid({ shots, label }: { shots: GridShot[]; label: string }) {
  if (!shots.length) return null;
  return (
    <ul className="shots" aria-label={label}>
      {shots.map((s, i) => {
        const name = `${s.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`;
        return (
          <li key={s.key} className={s.state}>
            <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${name}, פתיחה בגודל מלא`}>
              {s.kind === 'image'
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={s.url} alt="" loading="lazy" />
                : <video src={`${s.url}#t=0.1`} muted playsInline preload="metadata" />}
            </a>
            {s.kind === 'video' && <span className="shot-kind"><Icon name="video" />סרטון</span>}
            {s.who && <span className="shot-who">{s.who}</span>}
            {s.state === 'wait' && <span className="shot-state"><Icon name="offline" />בטלפון, יעלה כשתהיה קליטה</span>}
            {s.state === 'err' && <span className="shot-state err" role="alert">{s.error || 'לא עלה'}</span>}
            {s.stamp && <span className="shot-stamp" title={stampText(s.stamp)}>{stampShort(s.stamp)}</span>}
            {s.onRemove && (
              <button type="button" className="shot-x" onClick={s.onRemove} aria-label={`מחיקת ${name}`}><Icon name="trash" /></button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
