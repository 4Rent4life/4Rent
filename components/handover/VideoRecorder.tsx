'use client';
// Recording the one handover video inside the page: the back camera at 720p, up to 60 seconds,
// small enough to upload on a weak signal. Big round button to start and stop, a countdown,
// then "keep" or "record again". Phones without in-page recording get the phone's own camera
// (the file must be fresh, so it was taken now).
import { useEffect, useRef, useState } from 'react';
import { VIDEO_SECONDS } from '@/lib/handover';
import type { Stamp } from '@/lib/handover-media';
import { devicePlace, isFresh } from '@/lib/live-photo';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

type Clip = { blob: Blob; url: string; ext: string; stamp: Stamp };
const TYPES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export function VideoRecorder({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (c: Omit<Clip, 'url'>) => void }) {
  const live = useRef<HTMLVideoElement>(null), file = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream | null>(null), rec = useRef<MediaRecorder | null>(null);
  const [phase, setPhase] = useState<'start' | 'ready' | 'rec' | 'review' | 'native'>('start');
  const [secs, setSecs] = useState(0), [clip, setClip] = useState<Clip | null>(null), [err, setErr] = useState('');

  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; };
  const startCamera = async () => {
    setErr(''); setClip(null); setSecs(0);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setPhase('native'); return; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      if (live.current) { live.current.srcObject = stream.current; await live.current.play().catch(() => {}); }
      setPhase('ready');
    } catch { setPhase('native'); }
  };
  useEffect(() => { if (open) startCamera(); else { stop(); setPhase('start'); } return stop; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  const record = () => {
    if (!stream.current) return;
    const type = TYPES.find(t => MediaRecorder.isTypeSupported(t)) ?? '';
    const r = new MediaRecorder(stream.current, { mimeType: type || undefined, videoBitsPerSecond: 2_500_000 });
    const parts: Blob[] = [], started = Date.now(), place = devicePlace();
    r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    r.onstop = async () => {
      const p = await place;
      const blob = new Blob(parts, { type: r.mimeType || 'video/mp4' });
      setClip({ blob, url: URL.createObjectURL(blob), ext: blob.type.includes('webm') ? 'webm' : 'mp4',
        stamp: { taken_at: new Date(started).toISOString(), lat: p?.lat ?? null, lon: p?.lon ?? null, accuracy_m: p ? Math.round(p.accuracy) : null } });
      stop(); setPhase('review');
    };
    rec.current = r; r.start(1000); setPhase('rec');
  };
  useEffect(() => {
    if (phase !== 'rec') return;
    const t = setInterval(() => setSecs(s => { if (s + 1 >= VIDEO_SECONDS) rec.current?.stop(); return s + 1; }), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const fromPhone = async (f: File | undefined) => {
    if (!f) return;
    if (!isFresh(f)) { setErr('צריך לצלם עכשיו, במקום. סרטון מהגלריה לא מתקבל.'); return; }
    if (f.size > 50 * 1024 * 1024) { setErr('הסרטון ארוך מדי. צלמו עד דקה.'); return; }
    const p = await devicePlace();
    setClip({ blob: f, url: URL.createObjectURL(f), ext: f.name.split('.').pop()?.toLowerCase() || 'mp4',
      stamp: { taken_at: new Date(f.lastModified).toISOString(), lat: p?.lat ?? null, lon: p?.lon ?? null, accuracy_m: p ? Math.round(p.accuracy) : null } });
    setPhase('review');
  };
  const left = VIDEO_SECONDS - secs;

  return (
    <Modal open={open} onClose={() => { rec.current?.state === 'recording' && rec.current.stop(); onClose(); }} className="modal cam" labelledBy="camTitle">
      <div className="cam-body">
        <h2 id="camTitle">{phase === 'review' ? 'ככה יצא הסרטון' : 'צילום סרטון'}</h2>
        {phase !== 'review' && phase !== 'native' && (
          <div className="cam-view">
            <video ref={live} muted playsInline aria-label="מה שהמצלמה רואה" />
            {phase === 'rec' && <span className="cam-time" role="timer" aria-live="off"><i aria-hidden="true" />{`0:${String(left).padStart(2, '0')}`} נשאר</span>}
          </div>
        )}
        {phase === 'review' && clip && <video className="cam-clip" src={clip.url} controls playsInline aria-label="הסרטון שצילמת" />}
        {phase === 'native' && <p className="cam-lead">המכשיר הזה לא מצלם בתוך האתר. נפתח את המצלמה של הטלפון: צלמו סרטון של עד דקה.</p>}
        <p className="err" role="alert">{err}</p>

        {phase === 'ready' && <><button type="button" className="cam-shutter" onClick={record} aria-label="התחלת הצילום"><span /></button><p className="cam-lead">מקיפים את הפריט לאט, מכל הצדדים. עד דקה.</p></>}
        {phase === 'rec' && <button type="button" className="cam-shutter rec" onClick={() => rec.current?.stop()} aria-label="עצירת הצילום"><span /></button>}
        {phase === 'native' && (
          <>
            <button type="button" className="btn-primary hd-btn" onClick={() => file.current?.click()}><Icon name="video" />פתיחת המצלמה</button>
            <input ref={file} type="file" accept="video/*" capture="environment" hidden onChange={e => { fromPhone(e.target.files?.[0]); e.target.value = ''; }} />
          </>
        )}
        {phase === 'review' && clip && (
          <div className="cam-actions">
            <button type="button" className="btn-primary hd-btn" onClick={() => { const { url: _u, ...c } = clip; onSave(c); onClose(); }}><Icon name="check" />לשמור את הסרטון</button>
            <button type="button" className="btn-ghost hd-btn" onClick={startCamera}><Icon name="retake" />לצלם שוב</button>
          </div>
        )}
      </div>
    </Modal>
  );
}
