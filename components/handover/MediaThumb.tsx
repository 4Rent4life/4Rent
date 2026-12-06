'use client';
// One handover photo or video as a thumbnail; tapping it opens it full size in a dialog on our
// own site (never a new browser tab). Shows only the picture or video, nothing about when or
// where it was taken (staff see that in the admin).
import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';

export function MediaThumb({ url, kind, name }: { url: string; kind: 'image' | 'video'; name: string }) {
  const [open, setOpen] = useState(false);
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
