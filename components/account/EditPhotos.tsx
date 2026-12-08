'use client';
// Inside "עריכת פריט": the photos and videos of a published listing. Remove one, add more
// (up to 10 files, same size limits as publishing) and choose which photo is the card's
// ("ראשית"). The changes are saved with their own button; at least one photo must stay.
import { useEffect, useRef, useState } from 'react';
import { errorText } from '@/lib/errors';
import { loadItemMedia, saveItemMedia, type EditMedia } from '@/lib/item-media';
import { checkMedia, MEDIA_ACCEPT } from '@/lib/media';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

const MAX_FILES = 10;
let nextKey = 1;

export function EditPhotos({ itemId, onSaved }: { itemId: number; onSaved: () => void }) {
  const s = useStore();
  const [saved, setSaved] = useState<EditMedia[] | null>(null);
  const [list, setList] = useState<EditMedia[]>([]);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [ok, setOk] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const load = () => loadItemMedia(itemId).then(m => { setSaved(m); setList(m); }, e => { setSaved([]); setErr(errorText(e)); });
  useEffect(() => { setSaved(null); setErr(''); setOk(false); load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [itemId]);
  useEffect(() => () => list.forEach(m => m.file && URL.revokeObjectURL(m.url)), [list]);

  const add = (files: FileList | null) => {
    if (!files) return;
    const more: EditMedia[] = [];
    let problem = '';
    for (const f of Array.from(files)) {
      const c = checkMedia(f);
      if ('error' in c) { problem = c.error; continue; }
      if (list.length + more.length >= MAX_FILES) { problem = `אפשר עד ${MAX_FILES} קבצים`; break; }
      more.push({ key: `new${nextKey++}`, file: f, url: URL.createObjectURL(f), kind: c.kind });
    }
    setList(l => [...l, ...more]); setErr(problem); setOk(false);
  };
  const remove = (key: string) => { setList(l => l.filter(m => m.key !== key)); setErr(''); setOk(false); };
  const makeMain = (key: string) => { setList(l => { const m = l.find(x => x.key === key)!; return [m, ...l.filter(x => x.key !== key)]; }); setOk(false); };
  const changed = !!saved && (saved.length !== list.length || saved.some((m, i) => m.key !== list[i]?.key));
  const save = async () => {
    setBusy(true); setErr('');
    try { await saveItemMedia(itemId, s.user!.id, saved!, list); await load(); setOk(true); onSaved(); }
    catch (e) { setErr(errorText(e, 'משהו השתבש')); }
    finally { setBusy(false); }
  };

  if (saved === null) return <p className="hint-sm">טוענים את התמונות…</p>;
  const firstImage = list.findIndex(m => m.kind === 'image');
  return (
    <fieldset className="ep">
      <legend>תמונות וסרטונים</legend>
      <p className="hint-sm">התמונה הראשונה מוצגת בכרטיס. צריכה להישאר לפחות תמונה אחת.</p>
      <ul className="media-grid">
        {list.map((m, i) => (
          <li key={m.key} className="media-tile">
            {m.kind === 'image'
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={m.url} alt={`תמונה ${i + 1}`} />
              : <video src={m.url} muted playsInline preload="metadata" aria-label={`סרטון ${i + 1}`} />}
            {m.kind === 'video' && <span className="media-kind">סרטון</span>}
            {i === firstImage && <span className="media-kind main">ראשית</span>}
            {m.kind === 'image' && i !== firstImage && <button type="button" className="ep-main" disabled={busy} onClick={() => makeMain(m.key)}>הפיכה לראשית</button>}
            <button type="button" className="media-x" disabled={busy} aria-label={`הסרת ${m.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`} onClick={() => remove(m.key)}><Icon name="x" /></button>
          </li>
        ))}
        {list.length < MAX_FILES && (
          <li><button type="button" className="media-add" disabled={busy} onClick={() => input.current?.click()}><Icon name="camera" /><span>הוספת עוד</span></button></li>
        )}
      </ul>
      <input ref={input} type="file" accept={MEDIA_ACCEPT} multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      {ok && !changed && <p className="hint-sm" role="status">התמונות נשמרו.</p>}
      {changed && <button type="button" className="btn-primary wide" disabled={busy} aria-busy={busy} onClick={save}>{busy ? 'שומרים…' : 'שמירת התמונות'}</button>}
    </fieldset>
  );
}
