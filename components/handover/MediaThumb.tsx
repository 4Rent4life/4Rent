'use client';
// One handover photo or video as a thumbnail; tapping it opens it full size in a dialog on our
// own site (never a new browser tab). Shows only the picture or video, nothing about when or
// where it was taken (staff see that in the admin). Photos from before the stamp was removed
// are shown without their drawn band (lib/old-stamp.ts).
import { useEffect, useState } from 'react';
import { hasOldStamp, withoutStamp } from '@/lib/old-stamp';
import { Modal } from '@/components/ui/Modal';

export function MediaThumb({ url: raw, kind, name, uploadedAt }: { url: string; kind: 'image' | 'video'; name: string; uploadedAt?: string }) {
  const [open, setOpen] = useState(false);
  const old = kind === 'image' && hasOldStamp(uploadedAt);
  // an old photo waits for its cleaned copy, so the band never flashes
  const [clean, setClean] = useState<string | null>(null);
  useEffect(() => {
    if (!old) return;
    let made = '';
    withoutStamp(raw).then(u => { made = u; setClean(u); });
    return () => { if (made.startsWith('blob:')) URL.revokeObjectURL(made); };
  }, [old, raw]);
  const url = old ? clean : raw;
  if (!url) return <a role="presentation" aria-hidden />;
  return (
    <>
      <a href={url} role="button" aria-label={`${name}, פתיחה בגודל מלא`}
        onClick={e => { e.preventDefault(); setOpen(true); }}>
        {kind === 'image'
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={url} alt="" loading="lazy" />
          : <video src={`${url}#t=0.1`} muted playsInline preload="metadata" />}
      </a>
      <Modal open={open} onClose={() => setOpen(false)} className="modal hd-viewer">
        {kind === 'image'
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={url} alt={name} />
          : <video src={url} controls autoPlay playsInline />}
      </Modal>
    </>
  );
}
