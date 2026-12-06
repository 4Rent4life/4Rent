'use client';
// Step 1 of the handover documentation: photograph the item. At least one photo (up to 5 and
// one video), or the waiver "I chose not to photograph" with what that means.
import { MAX_PHOTOS, MAX_VIDEOS, type Stage } from '@/lib/handover';
import { Icon } from '@/components/ui/Icon';
import { Capture, type NewShot } from './Capture';
import { ShotGrid, type GridShot } from './ShotGrid';
import { Tick } from './Tick';

export function StepPhotos({ stage, shots, onSave, noMedia, setNoMedia, waiting }: {
  stage: Stage; shots: GridShot[]; onSave: (s: NewShot) => void;
  noMedia: boolean; setNoMedia: (v: boolean) => void; waiting: number;
}) {
  const ok = shots.filter(s => s.state !== 'err');
  const photos = ok.filter(s => s.kind === 'image').length, videos = ok.filter(s => s.kind === 'video').length;
  return (
    <>
      <p className="hd-lead">
        {stage === 'pickup'
          ? 'צלמו את הפריט מכל הצדדים, וגם כל שריטה או פגם שכבר יש בו. זה מה שמגן על שניכם אם תהיה שאלה בהמשך.'
          : 'צלמו את הפריט כמו שהוא עכשיו, מאותן זוויות כמו במסירה.'}
      </p>
      <p className="hd-count" aria-live="polite">
        <span className={photos ? 'on' : ''}><Icon name="camera" />{photos} מתוך {MAX_PHOTOS} תמונות</span>
        <span className={videos ? 'on' : ''}><Icon name="video" />{videos} מתוך {MAX_VIDEOS} סרטון</span>
      </p>
      <ShotGrid shots={shots} label="הצילומים שלך" />
      {waiting > 0 && (
        <p className="hd-note" role="status"><Icon name="offline" />
          {waiting === 1 ? 'צילום אחד שמור בטלפון, ויעלה' : `${waiting} צילומים שמורים בטלפון, ויעלו`} לבד כשתהיה קליטה. אפשר להמשיך בינתיים.
        </p>
      )}
      {!noMedia && <Capture photosLeft={MAX_PHOTOS - photos} videoLeft={MAX_VIDEOS - videos} onSave={onSave} />}
      {!ok.length && (
        <Tick checked={noMedia} onChange={setNoMedia} tone="warn"
          hint="בלי תיעוד שלך, אם תהיה שאלה על מצב הפריט, לא יהיו לך תמונות להיעזר בהן.">
          בחרתי לא לצלם, ואני מבין/ה מה זה אומר
        </Tick>
      )}
    </>
  );
}
