'use client';
// Publish an item. Rules: signed in (the opener checks that), at least one photo;
// more photos and videos optional. The listing goes live at once (no staff
// approval); the staff get an email and the item shows in "חדש להשכרה".
//
// Order of writes: the item is saved as a draft, the files are uploaded to the
// item-photos bucket, then the item is switched to active. If anything fails
// half way the draft stays hidden from everyone but its owner.
import { useEffect, useRef, useState } from 'react';
import { CATS, UNIT_LABEL, type Item, type PriceUnit } from '@/lib/data';
import { mediaUrl, supabase } from '@/lib/items';
import { MAX_IMAGE_MB, MAX_VIDEO_MB, ext, shrink } from '@/lib/media';
import { FEE, ils, listPrice } from '@/lib/money';
import { useStore } from '@/lib/store';
import { CityBox, type City } from './CityBox';
import { Icon } from './Icon';
import { Modal } from './Modal';

const MAX_FILES = 10;
type Media = { id: number; file: File; url: string; kind: 'image' | 'video' };
let nextId = 1;
const UNITS: PriceUnit[] = ['day', 'weekend', 'week', 'event'];
// the form in four short steps; each field belongs to one step
const STEPS = ['תמונות', 'מה משכירים', 'מחיר', 'איפה אוספים'];
const STEP_OF = { media: 0, name: 1, price: 2, city: 3, address: 3 } as const;
const FOCUS = { media: 'pMediaBtn', name: 'pName', price: 'pPrice', city: 'pCity', address: 'pAddr' } as const;

export function PublishDialog() {
  const s = useStore();
  const [name, setName] = useState(''), [price, setPrice] = useState('');
  const [cat, setCat] = useState(CATS.find(c => c.id !== 'all')!.id);
  const [city, setCity] = useState<City | null>(null);
  const [unit, setUnit] = useState<PriceUnit>('day');
  const [desc, setDesc] = useState(''), [address, setAddress] = useState('');
  const [media, setMedia] = useState<Media[]>([]);
  const [errs, setErrs] = useState<{ name?: string; price?: string; media?: string; address?: string; city?: string }>({});
  const [busy, setBusy] = useState(''), [failed, setFailed] = useState('');
  const [step, setStep] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const open = s.dialogs.publish && !!s.user;

  // free preview URLs when the dialog unmounts
  const mediaRef = useRef(media);
  mediaRef.current = media;
  useEffect(() => () => mediaRef.current.forEach(m => URL.revokeObjectURL(m.url)), []);

  const reset = () => {
    media.forEach(m => URL.revokeObjectURL(m.url));
    setName(''); setPrice(''); setDesc(''); setAddress(''); setMedia([]); setErrs({}); setFailed(''); setUnit('day'); setCity(null); setStep(0);
  };
  const close = () => { if (busy) return; s.open('publish', false); reset(); };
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

  const publish = async () => {
    const c = supabase(), u = s.user!;
    if (!c) throw new Error('הפרסום לא זמין כרגע. נסו שוב מאוחר יותר.');
    const { data: { session } } = await c.auth.getSession();
    if (!session) throw new Error('פג תוקף ההתחברות. התחברו מחדש ונסו שוב.');

    setBusy('שומרים את הפרטים…');
    const place = city!;
    const { data: cityRow } = await c.from('cities').select('id, region_id').eq('name_he', place.name).maybeSingle();
    if (!cityRow) throw new Error('לא מצאנו את היישוב. בחרו יישוב אחר מהרשימה.');
    // the public map shows an approximate spot (a few hundred metres off); the address stays private
    const { lat, lon } = place;
    const jitter = () => (Math.random() - 0.5) * 0.008;
    const { data: row, error } = await c.from('items').insert({
      category_id: cat, title: name.trim(), description: desc.trim(), price_agorot: Math.round(v * 100), price_unit: unit,
      city_id: cityRow.id, lat: lat + jitter(), lon: lon + jitter(), status: 'draft',
    }).select('id, lat, lon, created_at').single();
    if (error || !row) throw new Error(/לאמת/.test(error?.message ?? '') ? error!.message : 'לא הצלחנו לשמור את הפריט. נסו שוב.');
    const id = row.id as number;

    const { error: addrErr } = await c.from('item_private').insert({ item_id: id, pickup_address: address.trim() });
    if (addrErr) throw new Error('לא הצלחנו לשמור את כתובת האיסוף. נסו שוב.');

    // main photo first, then the other photos, then videos
    const ordered = [...media.filter(m => m.kind === 'image'), ...media.filter(m => m.kind === 'video')];
    const rows: { item_id: number; storage_path: string; sort: number; media_type: 'image' | 'video' }[] = [];
    for (const [i, m] of ordered.entries()) {
      setBusy(`מעלים ${m.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1} מתוך ${ordered.length}…`);
      const body = m.kind === 'image' ? await shrink(m.file).catch(() => m.file) : m.file;
      const type = body instanceof File ? m.file.type : 'image/jpeg';
      const path = `${u.id}/${id}/${i}-${crypto.randomUUID().slice(0, 8)}.${type === 'image/jpeg' ? 'jpg' : ext(m.file)}`;
      const up = await c.storage.from('item-photos').upload(path, body, { contentType: type, upsert: false });
      if (up.error) throw new Error(`ההעלאה של ${m.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1} נכשלה. נסו קובץ אחר או חיבור יציב יותר.`);
      rows.push({ item_id: id, storage_path: path, sort: i, media_type: m.kind });
    }
    const { error: phErr } = await c.from('item_photos').insert(rows);
    if (phErr) throw new Error('לא הצלחנו לשמור את התמונות. נסו שוב.');

    setBusy('מפרסמים…');
    const { error: liveErr } = await c.from('items').update({ status: 'active' }).eq('id', id);
    if (liveErr) throw new Error(liveErr.message.includes('מושעה') || liveErr.message.includes('לאמת') ? liveErr.message : 'לא הצלחנו לפרסם את הפריט. נסו שוב.');

    // staff email + refresh the cached pages (the item is already live even if this fails)
    fetch('/api/items/published', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ itemId: id }),
    }).catch(() => {});

    const item: Item = {
      id, title: name.trim(), categoryId: cat, price: listPrice(v), ownerPrice: v, unit, city: place.name, regionId: cityRow.region_id as string,
      lat: row.lat, lon: row.lon, ownerFirstName: u.first, ownerVerified: false, ownerTrusted: false,
      ownerId: u.id, ownerAvatar: u.avatar,
      rating: null, reviews: 0, views: 0, featured: false, createdAt: row.created_at,
      description: desc.trim() || undefined,
      photos: rows.filter(r => r.media_type === 'image').map(r => mediaUrl(r.storage_path)),
      videos: rows.filter(r => r.media_type === 'video').map(r => mediaUrl(r.storage_path)),
    };
    return item;
  };

  return (
    <Modal open={open} onClose={close} labelledBy="pTitle">
      <form className="modal-body publish-form" noValidate aria-busy={!!busy} onSubmit={async e => {
        e.preventDefault();
        if (busy) return;
        const next = {
          media: !hasPhoto ? 'צריך להוסיף לפחות תמונה אחת של הפריט' : undefined,
          name: name.trim().length < 3 ? 'כתבו שם לפריט, לפחות 3 תווים' : undefined,
          price: !(v >= 20) ? 'מחיר מינימלי הוא ₪20' : v > 100000 ? 'המחיר גבוה מדי' : undefined,
          city: !city ? 'בחרו יישוב מהרשימה: התחילו להקליד ולחצו על השם' : undefined,
          address: address.trim().length < 4 ? 'כתבו כתובת לאיסוף (רחוב ומספר)' : undefined,
        };
        setFailed('');
        const keys = (Object.keys(next) as (keyof typeof next)[]).filter(k => next[k]);
        if (step < STEPS.length - 1) {
          // "המשך": check only this step's fields
          const mine = keys.filter(k => STEP_OF[k] === step);
          setErrs(Object.fromEntries(mine.map(k => [k, next[k]])));
          if (mine.length) return document.getElementById(FOCUS[mine[0]])?.focus();
          setStep(step + 1);
          return;
        }
        setErrs(next);
        if (keys.length) {
          const first = keys.sort((a, b) => STEP_OF[a] - STEP_OF[b])[0];
          setStep(STEP_OF[first]);
          setTimeout(() => document.getElementById(FOCUS[first])?.focus(), 30);
          return;
        }
        try {
          const item = await publish();
          s.addItem(item);
          setBusy(''); s.open('publish', false); reset();
          s.toast('הפריט פורסם ומופיע עכשיו באתר');
          s.openItem(item.id);
        } catch (e2) {
          setBusy('');
          setFailed(e2 instanceof Error ? e2.message : 'משהו השתבש. נסו שוב.');
        }
      }}>
        <h2 id="pTitle">פרסום פריט להשכרה</h2>
        <div className="wiz-head" aria-live="polite">
          <span>שלב {step + 1} מתוך {STEPS.length}: <b>{STEPS[step]}</b></span>
          <span className="wiz-bar" aria-hidden="true">{STEPS.map((x, i) => <i key={x} className={i <= step ? 'on' : ''} />)}</span>
        </div>

        <div className="f" hidden={step !== 0}>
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
                <button type="button" className="media-x" disabled={!!busy} aria-label={`הסרת ${m.kind === 'image' ? 'תמונה' : 'סרטון'} ${i + 1}`} onClick={() => remove(m.id)}><Icon name="x" /></button>
              </li>
            ))}
            {media.length < MAX_FILES && (
              <li>
                <button type="button" id="pMediaBtn" className="media-add" disabled={!!busy} aria-describedby="pMediaHint pMediaErr" onClick={() => fileInput.current?.click()}>
                  <Icon name="camera" /><span>{media.length ? 'הוספת עוד' : 'הוספת תמונות'}</span>
                </button>
              </li>
            )}
          </ul>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple hidden
            onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
          <p className="err" id="pMediaErr" role="alert">{errs.media}</p>
        </div>

        <div hidden={step !== 1}>
        <div className="f"><label htmlFor="pName">שם הפריט <span aria-hidden="true">*</span></label>
          <input id="pName" required maxLength={80} placeholder="לדוגמה: אוהל ל-4 אנשים" value={name} onChange={e => setName(e.target.value)} aria-invalid={!!errs.name || undefined} />
          <p className="err" role="alert">{errs.name}</p></div>
        <div className="f"><label htmlFor="pCat">קטגוריה</label>
          <select id="pCat" value={cat} onChange={e => setCat(e.target.value)}>{CATS.filter(c => c.id !== 'all').map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
        <div className="f"><label htmlFor="pDesc">תיאור <span className="opt">(לא חובה)</span></label>
          <textarea id="pDesc" rows={3} maxLength={2000} placeholder="מצב הפריט, מה כלול, דגשים לשימוש" value={desc} onChange={e => setDesc(e.target.value)} /></div>
        </div>
        <div hidden={step !== 3}>
          <div className="f"><label htmlFor="pCity">יישוב <span aria-hidden="true">*</span></label>
            <CityBox inputId="pCity" value={city} onChange={c => { setCity(c); if (c) setErrs(x => ({ ...x, city: undefined })); }} invalid={!!errs.city} describedBy="pCityErr" />
            <p className="err" id="pCityErr" role="alert">{errs.city}</p></div>
          <div className="f"><label htmlFor="pAddr">כתובת לאיסוף <span aria-hidden="true">*</span></label>
            <input id="pAddr" autoComplete="street-address" maxLength={200} placeholder="רחוב ומספר" value={address} onChange={e => setAddress(e.target.value)} aria-describedby="pAddrHint" aria-invalid={!!errs.address || undefined} />
            <p className="hint-sm" id="pAddrHint">נחשפת רק לשוכר, ורק אחרי שהוא משלם. במפה מוצג מיקום משוער בלבד.</p>
            <p className="err" role="alert">{errs.address}</p></div>
        </div>
        <div hidden={step !== 2}>
        <div className="f2">
          <div className="f"><label htmlFor="pPrice">מחיר <span aria-hidden="true">*</span></label>
            <input id="pPrice" type="number" inputMode="numeric" min={20} required placeholder="₪" value={price} onChange={e => setPrice(e.target.value)} aria-invalid={!!errs.price || undefined} />
            <p className="err" role="alert">{errs.price}</p></div>
          <div className="f"><label htmlFor="pUnit">לכל</label>
            <select id="pUnit" value={unit} onChange={e => setUnit(e.target.value as PriceUnit)}>{UNITS.map(un => <option key={un} value={un}>{UNIT_LABEL[un].replace(/^ל/, '')}</option>)}</select></div>
        </div>
        <p className="hint" aria-live="polite">
          {v >= 20
            ? <>באתר יוצג {ils(listPrice(v))} {UNIT_LABEL[unit]}, כולל דמי התפעול של השוכר. באיסוף תקבלו {ils(v - Math.round(v * FEE * 100) / 100)}, אחרי דמי תפעול של 7.5%.</>
            : <>השוכרים יראו את המחיר שתקבעו יחד עם דמי התפעול שלהם (7.5%).</>}
        </p>
        </div>
        <div role="alert">{failed && <p className="form-alert"><Icon name="x" />{failed}</p>}</div>
        <div className="wiz-btns">
          {step > 0 && <button type="button" className="btn-ghost" disabled={!!busy} onClick={() => { setErrs({}); setStep(step - 1); }}>חזרה</button>}
          <button className="btn-primary" type="submit" disabled={!!busy} aria-busy={!!busy}>{busy || (step < STEPS.length - 1 ? 'המשך' : 'פרסום הפריט')}</button>
        </div>
        {step === STEPS.length - 1 && <p className="hint-sm center">הפריט מתפרסם מיד ומופיע ב״חדש להשכרה״.</p>}
      </form>
    </Modal>
  );
}
