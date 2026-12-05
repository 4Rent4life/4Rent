'use client';
// Endless horizontal carousel. The row renders its items three times
// (copy · original · copy, the original marked data-copy="1", the second copy
// data-copy="2") and keeps the reader in the middle: when scrolling gets near
// either edge, it moves by exactly one copy's width, which looks identical.
// Rows too short to scroll (all items fit) render once and don't loop.
// Works in RTL (negative scrollLeft) and LTR.
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

const useIso = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function useLoop(ref: RefObject<HTMLElement | null>, count: number, minItems = 4) {
  const [loop, setLoop] = useState(count >= minItems);
  // touch screens: move only once the finger and the glide have stopped (moving during the
  // glide stutters on phones); the copies on each side are wide enough for one long swipe
  const touch = () => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;

  useIso(() => { setLoop(count >= minItems); }, [count, minItems]);

  useIso(() => {
    const el = ref.current;
    if (!el) return;
    const sign = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    const copyWidth = () => {
      const a = el.querySelector<HTMLElement>('[data-copy="1"]'), b = el.querySelector<HTMLElement>('[data-copy="2"]');
      return a && b ? Math.abs(b.getBoundingClientRect().left - a.getBoundingClientRect().left) : 0;
    };
    const pos = () => Math.abs(el.scrollLeft);
    // instant, even where CSS asks for smooth scrolling: the jump must not show
    // (scroll-snap is paused for a frame, or it snaps straight back to where we were)
    const set = (p: number) => {
      el.style.scrollSnapType = 'none';
      el.scrollTo({ left: sign * p, behavior: 'instant' as ScrollBehavior });
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.scrollSnapType = ''; }));
    };

    if (!loop) {
      // not looping: start looping if the row grew wider than the screen
      if (count >= minItems && el.scrollWidth > el.clientWidth + 4) setLoop(true);
      return;
    }
    const W = copyWidth();
    if (W && W <= el.clientWidth + 4) { setLoop(false); return; }   // everything fits: no loop
    set(W);   // start at the original

    let t: ReturnType<typeof setTimeout> | null = null;
    const fix = () => {
      const w = copyWidth();
      if (!w) return;
      const p = pos();
      if (p < w * 0.5) set(p + w);
      else if (p > w * 1.5) set(p - w);
    };
    const isTouch = touch();
    const onScroll = () => {
      const max = el.scrollWidth - el.clientWidth, p = pos();
      // about to hit an edge: move now, one frame later so scroll-snap doesn't undo it
      if (p < 8 || p > max - 8) { requestAnimationFrame(() => requestAnimationFrame(fix)); }
      if (t) clearTimeout(t);
      t = setTimeout(fix, isTouch ? 220 : 120);        // otherwise once scrolling settles
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('scrollend', fix);
    const ro = new ResizeObserver(() => {
      const w = copyWidth();
      if (w && w <= el.clientWidth + 4) setLoop(false); else fix();
    });
    ro.observe(el);
    return () => {
      if (t) clearTimeout(t);
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('scrollend', fix);
      ro.disconnect();
    };
  }, [loop, count, minItems, ref]);

  return loop;
}

/** The copies to render: [0] before the original, [1] the original, [2] after. */
export const copiesOf = (loop: boolean) => (loop ? [0, 1, 2] : [1]);
