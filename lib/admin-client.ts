'use client';
// Browser side of the admin area: every call goes to POST /api/admin with the
// signed-in session. In local development only, ?sample=1 on any admin page
// switches to made-up data (lib/admin-sample.ts) for design work and screenshots.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './items';

export const sampleMode = () => {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return false;
  if (new URLSearchParams(location.search).get('sample') === '1') sessionStorage.setItem('4rent:adminSample', '1');
  return sessionStorage.getItem('4rent:adminSample') === '1';
};

export async function adminCall<T>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  if (sampleMode()) {
    const { sample } = await import('./admin-sample');
    await new Promise(r => setTimeout(r, 150));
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

/** Load once (and again when deps change); reload() after an action. */
export function useAdmin<T>(op: string, args: Record<string, unknown>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify(args);
  const reload = useCallback(async () => {
    setLoading(true);
    try { setData(await adminCall<T>(op, JSON.parse(key))); setErr(''); }
    catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש'); }
    finally { setLoading(false); }
  }, [op, key]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [reload, ...deps]);
  return { data, err, loading, reload, setData };
}

// formatting
export const ils = (ag: number) => `₪${(ag / 100).toLocaleString('he-IL', { minimumFractionDigits: ag % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const ilsShort = (ag: number) => { const v = ag / 100; return v >= 10000 ? `₪${(v / 1000).toLocaleString('he-IL', { maximumFractionDigits: 1 })}K` : ils(ag); };
export const dateShort = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' }) : '—');
export const dateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export const dayName = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('he-IL', { day: 'numeric', month: 'short' });
export const phone = (p: string) => { const d = p.replace(/\D/g, '').replace(/^972/, '0'); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3)}` : d; };
export function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 6e4);
  if (m < 1) return 'עכשיו';
  if (m < 60) return `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h < 24) return `לפני ${h} שע׳`;
  const d = Math.round(h / 24);
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
}
export const change = (v: number, prev: number) => (prev ? Math.round(((v - prev) / prev) * 100) : v ? 100 : 0);
