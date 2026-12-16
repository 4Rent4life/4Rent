'use client';
// Browser side of the admin area. Every call goes to POST /api/admin with the
// signed-in session. Results are kept in memory, so moving between admin pages
// shows the last data at once and refreshes it quietly in the background; the
// main lists are loaded in advance when the admin area opens.
// In local development only, ?sample=1 on any admin page switches to made-up
// data (lib/admin-sample.ts) for design work and screenshots.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { supabase } from './items';

export const sampleMode = () => {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return false;
  if (new URLSearchParams(location.search).get('sample') === '1') sessionStorage.setItem('4rent:adminSample', '1');
  return sessionStorage.getItem('4rent:adminSample') === '1';
};

export async function adminCall<T>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  if (sampleMode()) {
    const { sample } = await import('./admin-sample');
    await new Promise(r => setTimeout(r, 120));
    return sample(op, args) as T;
  }
  const { data: { session } } = await supabase()!.auth.getSession();
  if (!session) throw new Error('צריך להתחבר');
  const r = await fetch('/api/admin', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ op, ...args }),
  });
  const j = await r.json().catch(() => ({})) as { data?: T; error?: string };
  if (!r.ok) throw new Error(j.error || 'משהו השתבש. נסו שוב.');
  return j.data as T;
}

// ---------------------------------------------------------------- cache
type Entry = { data?: unknown; at: number; err?: string; loading: boolean };
const store = new Map<string, Entry>();
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const keyOf = (op: string, args: Record<string, unknown>) => `${op}:${JSON.stringify(args)}`;
const FRESH_MS = 20_000;

function load(op: string, args: Record<string, unknown>, force = false) {
  const k = keyOf(op, args), e = store.get(k);
  if (e?.loading) return;
  if (!force && e?.data !== undefined && Date.now() - e.at < FRESH_MS) return;
  store.set(k, { ...(e ?? { at: 0 }), loading: true });
  emit();
  adminCall(op, args).then(
    data => { store.set(k, { data, at: Date.now(), loading: false }); emit(); },
    err => { store.set(k, { ...(store.get(k) ?? { at: 0 }), err: err instanceof Error ? err.message : 'משהו השתבש', loading: false }); emit(); },
  );
}
/** Load in the background so the page is ready when opened. */
export const prefetchAdmin = (op: string, args: Record<string, unknown> = {}) => load(op, args);
/** After a change: everything is reloaded the next time it is shown. */
export const invalidateAdmin = () => { for (const [k, e] of store) store.set(k, { ...e, at: 0 }); emit(); };

/** Data for one call: cached data at once (if any), refreshed when older than 20 seconds. */
export function useAdmin<T>(op: string, args: Record<string, unknown> = {}) {
  const k = keyOf(op, args);
  const entry = useSyncExternalStore(
    cb => { subs.add(cb); return () => subs.delete(cb); },
    () => store.get(k), () => undefined,
  );
  const argsJson = JSON.stringify(args);
  useEffect(() => { load(op, JSON.parse(argsJson)); }, [op, argsJson]);
  const reload = useCallback(() => load(op, JSON.parse(argsJson), true), [op, argsJson]);
  return {
    data: (entry?.data as T | undefined) ?? null,
    err: entry?.data === undefined ? entry?.err ?? '' : '',
    loading: entry?.data === undefined,             // nothing to show yet
    refreshing: !!entry?.loading && entry.data !== undefined,
    at: entry?.at ?? 0,
    reload,
  };
}

/** For detail pages that change after an action. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

// ---------------------------------------------------------------- formatting
export const ils = (ag: number) => `₪${(ag / 100).toLocaleString('he-IL', { minimumFractionDigits: ag % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const ilsShort = (ag: number) => { const v = ag / 100; return v >= 10000 ? `₪${(v / 1000).toLocaleString('he-IL', { maximumFractionDigits: 1 })}K` : ils(ag); };
export const dateShort = (iso: string | null) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' }) : '—');
/** "29.11 בשעה 23:39" (Israel time; words keep the order right in Hebrew text) */
export const dateTime = (iso: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso), tz = { timeZone: 'Asia/Jerusalem' } as const;
  return `${d.toLocaleDateString('he-IL', { ...tz, day: 'numeric', month: 'numeric' })} בשעה ${d.toLocaleTimeString('he-IL', { ...tz, hour: '2-digit', minute: '2-digit' })}`;
};
/** "12 בנוב׳" */
export const dayName = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });
/** "יום ג׳, 12 בנובמבר" */
export const dayLong = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' });
export const phone = (p: string) => { const d = p.replace(/\D/g, '').replace(/^972/, '0'); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3)}` : d; };
export function ago(iso: string, now = Date.now()) {
  const m = Math.round((now - Date.parse(iso)) / 6e4);
  if (m < 1) return 'עכשיו';
  if (m < 60) return `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h < 24) return `לפני ${h} שע׳`;
  const d = Math.round(h / 24);
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
}
export const change = (v: number, prev: number) => (prev ? Math.round(((v - prev) / prev) * 100) : v ? 100 : 0);
