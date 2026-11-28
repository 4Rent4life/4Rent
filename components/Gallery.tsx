'use client';
// Item photos: swipe on touch screens (scroll-snap), arrows and thumbnails elsewhere.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Gallery({ photos, thumbs, alt, fallback, overlay }: {
  photos: string[]; thumbs: string[]; alt: string; fallback: ReactNode; overlay?: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [loaded, setLoaded] = useState<Set<number>>(new Set());

  // which slide is in view (works the same in RTL and LTR)
  useEffect(() => {
    const box = track.current;
    if (!box) return;
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) setAt(Number((e.target as HTMLElement).dataset.i));
    }), { root: box, threshold: 0.6 });
    box.querySelectorAll('.gal-slide').forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [photos.length]);

  const go = (i: number) => {
    const n = Math.max(0, Math.min(photos.length - 1, i));
    const el = track.current?.children[n] as HTMLElement | undefined;
    if (!el) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
  };

  if (!photos.length) return <div className="gallery gal-empty">{fallback}{overlay}</div>;

  return (
    <div className="gallery" role="region" aria-roledescription="גלריה" aria-label={`תמונות של ${alt}`}
      onKeyDown={e => { if (e.key === 'ArrowLeft') go(at + 1); if (e.key === 'ArrowRight') go(at - 1); }}>
      <div className="gal-main">
        <div className="gal-track" ref={track} tabIndex={0} aria-label="החליקו או השתמשו בחצים כדי לעבור בין התמונות">
          {photos.map((src, i) => (
            <div key={src} className={`gal-slide${loaded.has(i) ? ' is-loaded' : ''}`} data-i={i}
              role="group" aria-roledescription="תמונה" aria-label={`${i + 1} מתוך ${photos.length}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={i === 0 ? alt : `${alt}, תמונה ${i + 1}`} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false}
                onLoad={() => setLoaded(s => new Set(s).add(i))} />
            </div>
          ))}
        </div>
        {photos.length > 1 && <>
          <button type="button" className="gal-arrow prev" aria-label="התמונה הקודמת" disabled={at === 0} onClick={() => go(at - 1)}><Icon name="chev-r" /></button>
          <button type="button" className="gal-arrow next" aria-label="התמונה הבאה" disabled={at === photos.length - 1} onClick={() => go(at + 1)}><Icon name="chev-l" /></button>
          <span className="gal-count" aria-live="polite">{at + 1} / {photos.length}</span>
          <div className="gal-dots" aria-hidden="true">{photos.map((p, i) => <span key={p} className={i === at ? 'on' : ''} />)}</div>
        </>}
        {overlay}
      </div>
      {photos.length > 1 && (
        <div className="gal-thumbs">
          {thumbs.map((src, i) => (
            <button key={src} type="button" className={i === at ? 'is-on' : ''} aria-label={`תמונה ${i + 1}`} aria-current={i === at || undefined} onClick={() => go(i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
