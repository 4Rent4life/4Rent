'use client';
// A grid of handover photos and videos: uploaded ones, and mine that still wait on the phone
// (marked "בטלפון") or were refused (with the reason). Each opens full size on our site; mine can be deleted
// until the report is sent.
import { Icon } from '@/components/ui/Icon';
import { MediaThumb } from './MediaThumb';

export type GridShot = {
  key: string; url: string; kind: 'image' | 'video';
  state: 'up' | 'wait' | 'err'; error?: string; who?: string; uploadedAt?: string; onRemove?: () => void;
};

export function ShotGrid({ shots, label }: { shots: GridShot[]; label: string }) {
  if (!shots.length) return null;
  return (
    <ul className="shots" aria-label={label}>
      {shots.map((s, i) => {
        const name = `${s.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`;
        return (
          <li key={s.key} className={s.state}>
            <MediaThumb url={s.url} kind={s.kind} name={name} uploadedAt={s.uploadedAt} />
            {s.kind === 'video' && <span className="shot-kind"><Icon name="video" />סרטון</span>}
            {s.who && <span className="shot-who">{s.who}</span>}
            {s.state === 'wait' && <span className="shot-state"><Icon name="offline" />בטלפון, יעלה כשתהיה קליטה</span>}
            {s.state === 'err' && <span className="shot-state err" role="alert">{s.error || 'לא עלה'}</span>}
            {s.onRemove && (
              <button type="button" className="shot-x" onClick={s.onRemove} aria-label={`מחיקת ${name}`}><Icon name="trash" /></button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
