'use client';
// Pickup day: each side's photos and videos of the item (private bucket "handover").
import { useRef, useState } from 'react';
import { addPickupMedia, removePickupMedia, type PickupMedia } from '@/lib/bookings-client';
import { MEDIA_ACCEPT, checkMedia, ext, shrink } from '@/lib/media';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';

const MAX_PER_SIDE = 15;

export function MediaCard({ title, ok, media, editable, bookingId, uid, onChange, empty, demo }: {
  title: string; ok: boolean; media: PickupMedia[]; editable?: boolean; bookingId: number; uid: string;
  onChange: () => void; empty: string; demo?: boolean;
}) {
  const s = useStore();
  const camera = useRef<HTMLInputElement>(null), gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    if (demo) { s.toast('זו תצוגה לדוגמה'); return; }
    setErr('');
    const list = [...files].slice(0, Math.max(0, MAX_PER_SIDE - media.length));
    if (list.length < files.length) setErr(`אפשר עד ${MAX_PER_SIDE} קבצים מכל צד`);
    let done = 0;
    for (const f of list) {
      const c = checkMedia(f);
      if ('error' in c) { setErr(c.error); continue; }
      setBusy(`מעלים ${done + 1} מתוך ${list.length}…`);
      try {
        const blob = c.kind === 'image' ? await shrink(f) : f;
        await addPickupMedia(bookingId, uid, blob, c.kind, c.kind === 'image' ? 'jpg' : ext(f));
        done++;
      } catch (e) { setErr(errorText(e, 'ההעלאה נכשלה')); }
    }
    setBusy('');
    if (done) { s.toast(done === 1 ? 'הקובץ נשמר' : `${done} קבצים נשמרו`); onChange(); }
  };
  const drop = async (m: PickupMedia) => {
    if (demo) { s.toast('זו תצוגה לדוגמה'); return; }
    setBusy('מסירים…');
    try { await removePickupMedia(m); onChange(); } catch (e) { setErr(errorText(e, 'לא הצלחנו להסיר')); }
    finally { setBusy(''); }
  };
  return (
    <section className="pk-card" aria-label={title}>
      <h2>{title}<span className={`pk-ok${ok ? ' yes' : ''}`}>{ok ? <><Icon name="check" />אישר</> : 'עוד לא אישר'}</span></h2>
      {media.length ? (
        <ul className="pk-media">
          {media.map((m, i) => (
            <li key={m.id}>
              <a href={m.url} target="_blank" rel="noopener noreferrer" aria-label={`${m.media_type === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}, פתיחה בגודל מלא`}>
                {m.media_type === 'image'
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={m.url} alt="" loading="lazy" />
                  : <video src={m.url} muted playsInline preload="metadata" />}
              </a>
              {m.media_type === 'video' && <span className="media-kind">סרטון</span>}
              {editable && <button type="button" className="media-x" disabled={!!busy} aria-label={`הסרת ${m.media_type === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`} onClick={() => drop(m)}><Icon name="x" /></button>}
            </li>
          ))}
        </ul>
      ) : <p className="pk-none">{empty}</p>}
      {editable && (
        <>
          <div className="pk-add">
            <button type="button" className="btn-primary sm" disabled={!!busy} onClick={() => camera.current?.click()}><Icon name="camera" />צילום</button>
            <button type="button" className="btn-ghost sm" disabled={!!busy} onClick={() => gallery.current?.click()}><Icon name="plus" />מהגלריה</button>
          </div>
          {/* camera: opens the phone camera directly; gallery: photos and videos already taken */}
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
          <input ref={gallery} type="file" accept={MEDIA_ACCEPT} multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
          <p className="hint-sm" role="status">{busy || (media.length ? 'הוספה או הסרה של קובץ מבקשת משניכם לאשר שוב.' : '')}</p>
          <p className="err" role="alert">{err}</p>
        </>
      )}
    </section>
  );
}
