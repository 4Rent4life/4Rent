'use client';
// The page scrolls the window on computers, but inside <body> on phones (see
// globals.css: "phones: the page scrolls inside body"), so Safari's toolbar never
// shrinks and grows under the bottom bar. Scroll the page only through these.
export const pageScroller = (): Element =>
  ['auto', 'hidden'].includes(getComputedStyle(document.body).overflowY) ? document.body : (document.scrollingElement ?? document.documentElement);
export const scrollPageTo = (o: ScrollToOptions) => pageScroller().scrollTo(o);
export const scrollPageBy = (o: ScrollToOptions) => pageScroller().scrollBy(o);

/**
 * Glide the page to a position at one steady pace (the same for "בית" and "חיפוש" in the
 * bottom bar): 450–900 ms depending on the distance, eased at both ends. Returns how long it takes.
 * On phones a finger-flick keeps scrolling by momentum and wins over scripted scrolling, so the
 * page is held still (overflow hidden) for the glide: the downward run stops, then the page
 * glides back up.
 */
export function glidePageTo(top: number, done?: () => void): number {
  const el = pageScroller();
  const from = el.scrollTop, d = top - from;
  if (Math.abs(d) < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.scrollTo({ top, behavior: 'instant' as ScrollBehavior }); done?.(); return 0;
  }
  const ms = Math.min(900, Math.max(450, Math.abs(d) * 0.3));
  const hold = el === document.body ? document.body : null;
  if (hold) hold.style.overflowY = 'hidden';
  const t0 = performance.now();
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / ms);
    el.scrollTo({ top: from + d * ease(t), behavior: 'instant' as ScrollBehavior });
    if (t < 1) requestAnimationFrame(step);
    else { if (hold) hold.style.overflowY = ''; done?.(); }
  };
  requestAnimationFrame(step);
  return ms;
}
