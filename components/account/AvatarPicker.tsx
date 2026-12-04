'use client';
// The profile photo picker (personal area): choose, shrink to 256×256, remove.
import { useRef, useState } from 'react';
import { useStore } from '@/lib/store';
import { errorText } from '@/lib/errors';

// Square-crop and shrink a photo to 256×256 JPEG before it is uploaded (avatars bucket).
async function toAvatar(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight), size = 256;
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}

export function AvatarPicker() {
  const s = useStore();
  const u = s.user!;
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return setErr('אפשר להעלות רק תמונה (JPG, PNG או WEBP)');
    if (f.size > 8 * 1024 * 1024) return setErr('התמונה גדולה מדי. עד 8MB');
    let photo: Blob;
    try { photo = await toAvatar(f); } catch { return setErr('לא הצלחנו לקרוא את התמונה. נסו קובץ אחר'); }
    setBusy(true);
    try { await s.setAvatar(photo); setErr(''); s.toast('תמונת הפרופיל עודכנה'); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  };
  const drop = async () => {
    setBusy(true);
    try { await s.setAvatar(undefined); setErr(''); s.toast('תמונת הפרופיל הוסרה'); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  };
  return (
    <div className="avatar-picker">
      {u.avatar
        // eslint-disable-next-line @next/next/no-img-element
        ? <img className="avatar-lg" src={u.avatar} alt="תמונת הפרופיל שלך" />
        : <span className="avatar-lg avatar-empty" aria-hidden="true">{u.first.slice(0, 1)}</span>}
      <div className="avatar-actions">
        <b>תמונת פרופיל</b>
        <span className="hint-sm">לא חובה. כולם יראו אותה לצד השם שלכם, במודעות ובפרופיל.</span>
        <div className="avatar-btns">
          <button type="button" className="btn-ghost sm" disabled={busy} aria-busy={busy} onClick={() => input.current?.click()}>{busy ? 'מעלים…' : u.avatar ? 'החלפת תמונה' : 'הוספת תמונה'}</button>
          {u.avatar && <button type="button" className="link-btn" disabled={busy} onClick={drop}>הסרה</button>}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        <p className="err" role="alert">{err}</p>
      </div>
    </div>
  );
}
