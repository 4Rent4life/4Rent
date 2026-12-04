'use client';
// Item photos (and the owner's videos, after the photos): swipe on touch screens
// (scroll-snap), arrows and thumbnails elsewhere.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

export function Gallery({ photos, thumbs, videos = [], alt, fallback, overlay }: {
  photos: string[]; thumbs: string[]; videos?: string[]; alt: string; fallback: ReactNode; overlay?: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [loaded, setLoaded] = useState<Set<number>>(new Set());
  const slides = [...photos.map(src => ({ src, video: false })), ...videos.map(src => ({ src, video: true }))];
  const n = slides.length;

  // which slide is in view (works the same in RTL and LTR)
  useEffect(() => {
    const box = track.current;
    if (!box) return;
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) setAt(Number((e.target as HTMLElement).dataset.i));
    }), { root: box, threshold: 0.6 });
    box.querySelectorAll('.gal-slide').forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [n]);

  // a video that scrolls out of view stops
  useEffect(() => {
    track.current?.querySelectorAll('video').forEach(v => { if (Number(v.dataset.i) !== at) v.pause(); });
  }, [at]);

  const go = (i: number) => {
    const k = Math.max(0, Math.min(n - 1, i));
    const el = track.current?.children[k] as HTMLElement | undefined;
    if (!el) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
  };

  if (!n) return <div className="gallery gal-empty">{fallback}{overlay}</div>;

  return (
    <div className="gallery" role="region" aria-roledescription="גלריה" aria-label={`תמונות של ${alt}`}
      onKeyDown={e => { if (e.key === 'ArrowLeft') go(at + 1); if (e.key === 'ArrowRight') go(at - 1); }}>
      <div className="gal-main">
        <div className="gal-track" ref={track} tabIndex={0} aria-label="החליקו או השתמשו בחצים כדי לעבור בין התמונות">
          {slides.map(({ src, video }, i) => (
            <div key={src} className={`gal-slide${loaded.has(i) || video ? ' is-loaded' : ''}`} data-i={i}
              role="group" aria-roledescription={video ? 'סרטון' : 'תמונה'} aria-label={`${i + 1} מתוך ${n}`}>
              {video
                ? <video src={src} data-i={i} controls playsInline preload="metadata" aria-label={`סרטון של ${alt}`} />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={src} alt={i === 0 ? alt : `${alt}, תמונה ${i + 1}`} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false}
                    onLoad={() => setLoaded(s => new Set(s).add(i))} />}
            </div>
          ))}
        </div>
        {n > 1 && <>
          <button type="button" className="gal-arrow prev" aria-label="הקודם" disabled={at === 0} onClick={() => go(at - 1)}><Icon name="chev-r" /></button>
          <button type="button" className="gal-arrow next" aria-label="הבא" disabled={at === n - 1} onClick={() => go(at + 1)}><Icon name="chev-l" /></button>
          <span className="gal-count" aria-live="polite">{at + 1} / {n}</span>
          <div className="gal-dots" aria-hidden="true">{slides.map((s, i) => <span key={s.src} className={i === at ? 'on' : ''} />)}</div>
        </>}
        {overlay}
      </div>
      {n > 1 && (
        <div className="gal-thumbs">
          {slides.map(({ src, video }, i) => (
            <button key={src} type="button" className={`${i === at ? 'is-on' : ''}${video ? ' is-video' : ''}`} aria-label={video ? `סרטון ${i + 1 - photos.length}` : `תמונה ${i + 1}`}
              aria-current={i === at || undefined} onClick={() => go(i)}>
              {video
                ? <Icon name="camera" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={thumbs[i] ?? src} alt="" loading="lazy" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
