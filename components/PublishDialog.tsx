'use client';
// Publish an item (demo: nothing is uploaded yet). Rules: signed in only (the
// opener checks that), at least one photo; more photos and videos optional.
import { useEffect, useRef, useState } from 'react';
import { CATS, REGIONS } from '@/lib/data';
import { FEE, ils } from '@/lib/money';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';
import { Modal } from './Modal';

const MAX_FILES = 10;
const MAX_IMAGE_MB = 8;
const MAX_VIDEO_MB = 50;
type Media = { id: number; file: File; url: string; kind: 'image' | 'video' };
let nextId = 1;

export function PublishDialog() {
  const s = useStore();
  const [name, setName] = useState(''), [price, setPrice] = useState('');
  const [media, setMedia] = useState<Media[]>([]);
  const [errs, setErrs] = useState<{ name?: string; price?: string; media?: string }>({});
  const fileInput = useRef<HTMLInputElement>(null);
  const open = s.dialogs.publish && !!s.user;

  // free preview URLs when the dialog unmounts
  const mediaRef = useRef(media);
  mediaRef.current = media;
  useEffect(() => () => mediaRef.current.forEach(m => URL.revokeObjectURL(m.url)), []);

  const reset = () => { media.forEach(m => URL.revokeObjectURL(m.url)); setName(''); setPrice(''); setMedia([]); setErrs({}); };
  const close = () => { s.open('publish', false); reset(); };
  const v = +price || 0;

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
    setErrs(e => ({ ...e, media: problem || undefined }));
  };
  const remove = (id: number) => {
    const gone = media.find(x => x.id === id);
    if (gone) URL.revokeObjectURL(gone.url);
    setMedia(m => m.filter(x => x.id !== id));
  };
  const hasPhoto = media.some(m => m.kind === 'image');

  return (
    <Modal open={open} onClose={close} labelledBy="pTitle">
      <form className="modal-body publish-form" noValidate onSubmit={e => {
        e.preventDefault();
        const next = {
          media: !hasPhoto ? 'צריך להוסיף לפחות תמונה אחת של הפריט' : undefined,
          name: name.trim().length < 3 ? 'כתבו שם לפריט, לפחות 3 תווים' : undefined,
          price: !(v >= 20) ? 'מחיר מינימלי הוא ₪20' : undefined,
        };
        setErrs(next);
        if (next.media) return document.getElementById('pMediaBtn')?.focus();
        if (next.name) return document.getElementById('pName')?.focus();
        if (next.price) return document.getElementById('pPrice')?.focus();
        close();
        s.toast('הפריט נשלח לאישור. נודיע לכם כשיתפרסם');
      }}>
        <h2 id="pTitle">פרסום פריט להשכרה</h2>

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
                <button type="button" className="media-x" aria-label={`הסרת ${m.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`} onClick={() => remove(m.id)}><Icon name="x" /></button>
              </li>
            ))}
            {media.length < MAX_FILES && (
              <li>
                <button type="button" id="pMediaBtn" className="media-add" aria-describedby="pMediaHint pMediaErr" onClick={() => fileInput.current?.click()}>
                  <Icon name="camera" /><span>{media.length ? 'הוספת עוד' : 'הוספת תמונות'}</span>
                </button>
              </li>
            )}
          </ul>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple hidden
            onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
          <p className="err" id="pMediaErr" role="alert">{errs.media}</p>
        </div>

        <div className="f"><label htmlFor="pName">שם הפריט <span aria-hidden="true">*</span></label>
          <input id="pName" required placeholder="לדוגמה: אוהל ל-4 אנשים" value={name} onChange={e => setName(e.target.value)} aria-invalid={!!errs.name || undefined} />
          <p className="err" role="alert">{errs.name}</p></div>
        <div className="f2">
          <div className="f"><label htmlFor="pCat">קטגוריה</label>
            <select id="pCat">{CATS.filter(c => c.id !== 'all').map(c => <option key={c.id}>{c.label}</option>)}</select></div>
          <div className="f"><label htmlFor="pCity">עיר</label>
            <select id="pCity">{REGIONS.map(r => <optgroup key={r.id} label={r.label}>{r.cities.map(c => <option key={c}>{c}</option>)}</optgroup>)}</select></div>
        </div>
        <div className="f2">
          <div className="f"><label htmlFor="pPrice">מחיר <span aria-hidden="true">*</span></label>
            <input id="pPrice" type="number" inputMode="numeric" min={20} required placeholder="₪" value={price} onChange={e => setPrice(e.target.value)} aria-invalid={!!errs.price || undefined} />
            <p className="err" role="alert">{errs.price}</p></div>
          <div className="f"><label htmlFor="pUnit">לכל</label>
            <select id="pUnit"><option>יום</option><option>סופ״ש</option><option>שבוע</option><option>אירוע</option></select></div>
        </div>
        <p className="hint">אחרי עמלה של 7.5% תקבלו {ils(v - Math.round(v * FEE * 100) / 100)} באיסוף.</p>
        <button className="btn-primary wide" type="submit">פרסום הפריט</button>
      </form>
    </Modal>
  );
}
