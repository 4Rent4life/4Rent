'use client';
// The Cloudflare Turnstile box ("are you a person"). Shows nothing until NEXT_PUBLIC_TURNSTILE_SITE_KEY
// is set. A token works once: call `reset` (change `again`) after every use to get a new one.
import { useEffect, useRef } from 'react';

type Api = { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void };
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
export const turnstileNeeded = !!SITE_KEY;

let loading: Promise<Api> | null = null;
function load(): Promise<Api> {
  const w = window as unknown as { turnstile?: Api };
  if (w.turnstile) return Promise.resolve(w.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve((window as unknown as { turnstile: Api }).turnstile);
    s.onerror = () => { loading = null; reject(new Error('turnstile')); };
    document.head.appendChild(s);
  });
  return loading;
}

export function Turnstile({ onToken, again }: { onToken: (token: string) => void; again: number }) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  useEffect(() => {
    if (!SITE_KEY || !box.current) return;
    let id: string | undefined, api: Api | undefined, dead = false;
    cb.current('');
    load().then(t => {
      if (dead || !box.current) return;
      api = t;
      id = t.render(box.current, { sitekey: SITE_KEY, language: 'he', callback: (tok: string) => cb.current(tok), 'expired-callback': () => cb.current(''), 'error-callback': () => cb.current('') });
    }, () => {});
    return () => { dead = true; if (id && api) api.remove(id); };
  }, [again]);
  return SITE_KEY ? <div ref={box} className="ts-box" /> : null;
}
