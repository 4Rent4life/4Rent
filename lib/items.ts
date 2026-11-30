// Loading items: from Supabase when the project settings are present,
// otherwise the demo items (same data as supabase/seed.sql).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO_ITEMS, regionOfCity, type Item, type PriceUnit } from './data';
import { renterPrice } from './money';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const hasSupabase = Boolean(URL && ANON);

// "השאר אותי מחובר": checked (the default) keeps the session in localStorage, so it
// survives closing the browser; unchecked keeps it in sessionStorage, gone when the browser closes.
const REMEMBER = '4rent:remember';
const remembered = () => { try { return localStorage.getItem(REMEMBER) !== '0'; } catch { return true; } };
export const setRemember = (on: boolean) => { try { localStorage.setItem(REMEMBER, on ? '1' : '0'); } catch { /* private mode */ } };
const authStorage = {
  getItem: (k: string) => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
  setItem: (k: string, v: string) => {
    try {
      const keep = remembered();
      (keep ? localStorage : sessionStorage).setItem(k, v);
      (keep ? sessionStorage : localStorage).removeItem(k);
    } catch { /* private mode */ }
  },
  removeItem: (k: string) => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* private mode */ } },
};

let client: SupabaseClient | null = null;
/** In the browser the client keeps the signed-in session (see above); on the server it never does. */
export function supabase() {
  if (!hasSupabase) return null;
  const browser = typeof window !== 'undefined';
  client ??= createClient(URL!, ANON!, {
    auth: {
      persistSession: browser, autoRefreshToken: browser, detectSessionInUrl: false, storageKey: '4rent-auth',
      ...(browser ? { storage: authStorage } : {}),
    },
  });
  return client;
}

const publicUrl = (bucket: string, path: string) => `${URL}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
/** Public URL of a file in the item-photos bucket. */
export const mediaUrl = (path: string) => publicUrl('item-photos', path);
/** Public URL of a profile photo (avatars bucket). */
export const avatarUrl = (path: string) => publicUrl('avatars', path);

type Row = {
  id: number; title: string; category_id: string; price_agorot: number; price_unit: PriceUnit;
  city: string; region_id: string; lat: number; lon: number;
  owner_first_name: string | null; owner_verified: boolean; owner_trusted: boolean;
  rating_avg: number | null; rating_count: number; views: number; is_featured: boolean; created_at: string;
  description?: string | null; media?: { path: string; type: 'image' | 'video' }[] | null;
  owner_id?: string | null; owner_avatar_path?: string | null;
};

const toItem = (r: Row): Item => {
  const media = r.media ?? [];
  return {
    id: r.id, title: r.title, categoryId: r.category_id, price: renterPrice(r.price_agorot / 100), ownerPrice: r.price_agorot / 100, unit: r.price_unit,
    city: r.city, regionId: r.region_id, lat: r.lat, lon: r.lon,
    ownerFirstName: r.owner_first_name ?? '', ownerVerified: r.owner_verified, ownerTrusted: r.owner_trusted,
    rating: r.rating_avg === null ? null : Number(r.rating_avg), reviews: r.rating_count, views: r.views,
    featured: r.is_featured, createdAt: r.created_at,
    description: r.description || undefined,
    photos: media.filter(m => m.type === 'image').map(m => mediaUrl(m.path)),
    videos: media.filter(m => m.type === 'video').map(m => mediaUrl(m.path)),
    ownerId: r.owner_id ?? undefined,
    ownerAvatar: r.owner_avatar_path ? avatarUrl(r.owner_avatar_path) : undefined,
  };
};

export async function loadItems(): Promise<{ items: Item[]; source: 'supabase' | 'demo' }> {
  const sb = supabase();
  if (!sb) return { items: DEMO_ITEMS, source: 'demo' };
  const { data, error } = await sb.rpc('search_items', { p_limit: 100 });
  if (error) {
    console.error('loadItems: falling back to demo items:', error.message);
    return { items: DEMO_ITEMS, source: 'demo' };
  }
  return { items: (data as Row[]).map(toItem), source: 'supabase' };
}

const dayIndex = (d: Date) => {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - t.getTime()) / 864e5);
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Ids of items that are free for the whole date span.
export async function freeOnDates(items: Item[], source: 'supabase' | 'demo', start: Date, end: Date): Promise<Set<number>> {
  const sb = supabase();
  if (source === 'supabase' && sb) {
    const { data, error } = await sb.rpc('search_items', { p_start: iso(start), p_end: iso(end), p_limit: 100 });
    if (!error) return new Set((data as Row[]).map(r => r.id));
  }
  const s = dayIndex(start), e = dayIndex(end);
  return new Set(items.filter(it => !it.busy || e < it.busy[0] || s > it.busy[1]).map(it => it.id));
}

export function isFree(it: Item, start: Date | null, end: Date | null) {
  if (!start || !it.busy) return true;
  const s = dayIndex(start), e = dayIndex(end ?? start);
  return e < it.busy[0] || s > it.busy[1];
}

export { regionOfCity };
