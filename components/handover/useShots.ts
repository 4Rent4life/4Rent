'use client';
// My photos and videos for one stage that are still on the phone (lib/handover-queue.ts):
// lists them with preview links, uploads them whenever there is a connection (now, when the
// signal comes back, and every 20 seconds while some wait) and tells the page when one went up.
import { useCallback, useEffect, useRef, useState } from 'react';
import { dropShot, keepStorage, listShots, saveShot, uploadShots, type LocalShot } from '@/lib/handover-queue';
import type { Stage } from '@/lib/handover';

export type Shot = LocalShot & { url: string };

export function useShots(bookingId: number, stage: Stage, uid: string, onUploaded: () => void, demo?: boolean) {
  const [local, setLocal] = useState<Shot[]>([]);
  const urls = useRef<string[]>([]);
  const uploaded = useRef(onUploaded);
  uploaded.current = onUploaded;

  const refresh = useCallback(async () => {
    const list = await listShots(bookingId, stage, uid).catch(() => []);
    urls.current.forEach(u => URL.revokeObjectURL(u));
    const next = list.map(s => ({ ...s, url: URL.createObjectURL(s.blob) }));
    urls.current = next.map(s => s.url);
    setLocal(next);
  }, [bookingId, stage, uid]);

  const push = useCallback(async (retryRefused = false) => {
    if (demo) return;
    const n = await uploadShots(uid, retryRefused).catch(() => 0);
    await refresh();
    if (n) uploaded.current();
  }, [uid, refresh, demo]);

  useEffect(() => {
    keepStorage();
    refresh().then(() => push());
    const online = () => push();
    window.addEventListener('online', online);
    return () => { window.removeEventListener('online', online); urls.current.forEach(u => URL.revokeObjectURL(u)); };
  }, [refresh, push]);

  const waiting = local.some(s => !s.error);
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => push(), 20e3);
    return () => clearInterval(t);
  }, [waiting, push]);

  const add = async (s: Omit<LocalShot, 'id' | 'created' | 'bookingId' | 'stage' | 'uid'>) => {
    await saveShot({ ...s, bookingId, stage, uid });
    await refresh();
    push();
  };
  const remove = async (id: number) => { await dropShot(id); await refresh(); };
  return { local, add, remove, retry: () => push(true) };
}
