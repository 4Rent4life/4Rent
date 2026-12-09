'use client';
// The two big camera buttons of the photo step. A photo opens the phone's camera (live only:
// a file from the gallery is refused), its time and place are saved with it (never shown), and it is shown full size
// with "keep" or "take again" before it is saved. The video is recorded in the page
// (VideoRecorder). Saved files go to the phone's storage first (useShots), then up.
import { useRef, useState } from 'react';
import type { Stamp } from '@/lib/handover-media';
import { isFresh, makeStamp, shrinkPhoto } from '@/lib/live-photo';
import { checkMedia } from '@/lib/media';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { VideoRecorder } from './VideoRecorder';

export type NewShot = { kind: 'image' | 'video'; blob: Blob; ext: string; stamp: Stamp };

export function Capture({ photosLeft, videoLeft, onSave }: { photosLeft: number; videoLeft: number; onSave: (s: NewShot) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [review, setReview] = useState<(NewShot & { url: string }) | null>(null);
  const [filming, setFilming] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');

  const take = () => { setErr(''); input.current?.click(); };
  const got = async (f: File | undefined) => {
    if (!f) return;
    const c = checkMedia(f);
    if ('error' in c || c.kind !== 'image') { setErr('error' in c ? c.error : 'כאן מצלמים תמונה. לסרטון יש כפתור משלו.'); return; }
    if (!isFresh(f)) { setErr('צריך לצלם עכשיו, במקום. תמונה מהגלריה לא מתקבלת.'); return; }
    setBusy(true);
    try {
      const stamp = await makeStamp(f);
      const blob = await shrinkPhoto(f);
      setReview({ kind: 'image', blob, ext: 'jpg', stamp, url: URL.createObjectURL(blob) });
    } catch { setErr('לא הצלחנו לקרוא את התמונה. נסו לצלם שוב.'); }
    finally { setBusy(false); }
  };
  const close = () => { if (review) URL.revokeObjectURL(review.url); setReview(null); };

  return (
    <>
      <div className="cap-btns">
        <button type="button" className="btn-primary hd-btn" disabled={!photosLeft || busy} onClick={take} aria-busy={busy}>
          <Icon name="camera" />{busy ? 'מכינים את התמונה…' : photosLeft ? 'צילום תמונה' : 'צילמת 5 תמונות'}
        </button>
        <button type="button" className="btn-ghost hd-btn" disabled={!videoLeft} onClick={() => { setErr(''); setFilming(true); }}>
          <Icon name="video" />{videoLeft ? 'צילום סרטון (לא חובה)' : 'יש סרטון'}
        </button>
      </div>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={e => { got(e.target.files?.[0]); e.target.value = ''; }} />
      <p className="err" role="alert">{err}</p>

      <Modal open={!!review} onClose={close} className="modal cam" labelledBy="revTitle">
        {review && (
          <div className="cam-body">
            <h2 id="revTitle">ככה יצאה התמונה</h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="cam-clip" src={review.url} alt="התמונה שצילמת" />
            <p className="cam-lead">רואים טוב את הפריט? אם לא, אפשר לצלם שוב.</p>
            <div className="cam-actions">
              <button type="button" className="btn-primary hd-btn" onClick={() => { const { url: _u, ...s } = review; onSave(s); close(); }}><Icon name="check" />לשמור את התמונה</button>
              <button type="button" className="btn-ghost hd-btn" onClick={() => { close(); take(); }}><Icon name="retake" />לצלם שוב</button>
            </div>
          </div>
        )}
      </Modal>
      <VideoRecorder open={filming} onClose={() => setFilming(false)} onSave={c => onSave({ kind: 'video', ...c })} />
    </>
  );
}
