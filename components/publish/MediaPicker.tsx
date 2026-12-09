'use client';
// The publish form's photos and videos: the tiles with previews (the first photo is marked
// "ראשית", it becomes the card photo), the remove buttons, and adding files with size checks.
import { useRef } from 'react';
import { MAX_IMAGE_MB, MAX_VIDEO_MB } from '@/lib/media';
import { Icon } from '@/components/ui/Icon';

const MAX_FILES = 10;
/** A chosen file with its preview URL (revoke it when the file is dropped). */
export type Media = { id: number; file: File; url: string; kind: 'image' | 'video' };
let nextId = 1;

export function MediaPicker({ media, setMedia, error, setError, disabled }: {
  media: Media[];
  setMedia: (f: (m: Media[]) => Media[]) => void;
  error?: string;
  setError: (msg: string | undefined) => void;
  disabled: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const added: Media[] = [];
    let problem = '';
    for (const f of Array.from(files)) {
      const kind = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : null;
      if (!kind) { problem = 'אפשר להעלות רק תמונות וסרטונים'; continue; }
      const limit = kind === 'image' ? MAX_IMAGE_MB : MAX_VIDEO_MB;
      if (f.size > limit * 1024 * 1024) { problem = `${kind === 'image' ? 'תמונה' : 'סרטון'} גדול מדי. עד ${limit}MB`; continue; }
      if (media.length + added.length >= MAX_FILES) { problem = `אפשר עד ${MAX_FILES} קבצים`; break; }
      added.push({ id: nextId++, file: f, url: URL.createObjectURL(f), kind });
    }
    setMedia(m => [...m, ...added]);
    setError(problem || undefined);
  };
  const remove = (id: number) => {
    const gone = media.find(x => x.id === id);
    if (gone) URL.revokeObjectURL(gone.url);
    setMedia(m => m.filter(x => x.id !== id));
  };

  return (
    <div className="f">
      <span className="field-label" id="pMediaLbl">תמונות וסרטונים <span aria-hidden="true">*</span></span>
      <p className="hint-sm" id="pMediaHint">לפחות תמונה אחת של הפריט עצמו. אפשר להוסיף עוד תמונות וסרטונים, עד {MAX_FILES} קבצים. התמונה הראשונה תוצג בכרטיס.</p>
      <ul className="media-grid" aria-labelledby="pMediaLbl">
        {media.map((m, i) => (
          <li key={m.id} className="media-tile">
            {m.kind === 'image'
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={m.url} alt={`תמונה ${i + 1}`} />
              : <video src={m.url} muted playsInline preload="metadata" aria-label={`סרטון ${i + 1}`} />}
            {m.kind === 'video' && <span className="media-kind">סרטון</span>}
            {i === media.findIndex(x => x.kind === 'image') && <span className="media-kind main">ראשית</span>}
            <button type="button" className="media-x" disabled={disabled} aria-label={`הסרת ${m.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`} onClick={() => remove(m.id)}><Icon name="x" /></button>
          </li>
        ))}
        {media.length < MAX_FILES && (
          <li>
            <button type="button" id="pMediaBtn" className="media-add" disabled={disabled} aria-describedby="pMediaHint pMediaErr" onClick={() => fileInput.current?.click()}>
              <Icon name="camera" /><span>{media.length ? 'הוספת עוד' : 'הוספת תמונות'}</span>
            </button>
          </li>
        )}
      </ul>
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple hidden
        onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
      <p className="err" id="pMediaErr" role="alert">{error}</p>
    </div>
  );
}
