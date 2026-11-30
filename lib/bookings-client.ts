'use client';
// Browser side of the booking flow: calls to our API routes (which add the
// emails) and to the database directly for reads, plus live updates.
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { BookingRow, ChatMessage } from './booking';
import { mediaUrl, supabase } from './items';

const sb = () => {
  const c = supabase();
  if (!c) throw new Error('ההזמנות לא זמינות כרגע. נסו שוב מאוחר יותר.');
  return c;
};

async function call<T>(path: string, body: object): Promise<T> {
  const { data: { session } } = await sb().auth.getSession();
  if (!session) throw new Error('צריך להתחבר קודם');
  const r = await fetch(path, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error || 'משהו השתבש. נסו שוב.');
  return j as T;
}

// every listener gets its own channel: two listeners on one channel name make supabase-js throw
const uniq = () => Math.random().toString(36).slice(2, 10);

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const requestBooking = (itemId: number, start: Date, end: Date, message: string) =>
  call<{ id: number }>('/api/bookings', { itemId, start: iso(start), end: iso(end), message });
export const setBookingStatus = (id: number, to: string) => call<{ ok: true; status: string }>(`/api/bookings/${id}/status`, { to });
export const sendMessage = (id: number, body: string) => call<ChatMessage>(`/api/bookings/${id}/messages`, { body });

export async function myBookings(id?: number): Promise<BookingRow[]> {
  const { data, error } = await sb().rpc('my_bookings', id ? { p_booking_id: id } : {});
  if (error) throw new Error('לא הצלחנו לטעון את ההזמנות. נסו לרענן.');
  return (data ?? []) as BookingRow[];
}

export async function loadMessages(id: number): Promise<ChatMessage[]> {
  const { data, error } = await sb().from('booking_messages').select('id, booking_id, sender_id, body, created_at')
    .eq('booking_id', id).order('created_at').order('id').limit(500);
  if (error) throw new Error('לא הצלחנו לטעון את ההודעות.');
  return (data ?? []) as ChatMessage[];
}

export const markRead = (id: number) => sb().rpc('mark_booking_read', { p_booking_id: id }).then(() => {}, () => {});

/** Live updates for one booking: new messages and status / read changes. */
export function watchBooking(id: number, on: { message: (m: ChatMessage) => void; booking: () => void }): () => void {
  const c = supabase();
  if (!c) return () => {};
  const ch: RealtimeChannel = c.channel(`booking-${id}-${uniq()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'booking_messages', filter: `booking_id=eq.${id}` },
      p => on.message(p.new as ChatMessage))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${id}` }, () => on.booking())
    .subscribe();
  return () => { c.removeChannel(ch); };
}

/** Live updates for everything of mine (badges, lists): any change → refresh. */
export function watchMine(uid: string, refresh: () => void): () => void {
  const c = supabase();
  if (!c) return () => {};
  let t: ReturnType<typeof setTimeout> | null = null;
  const soon = () => { if (t) clearTimeout(t); t = setTimeout(refresh, 400); };
  const ch = c.channel(`mine-${uid}-${uniq()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, soon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `owner_id=eq.${uid}` }, soon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `renter_id=eq.${uid}` }, soon)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'booking_messages' }, soon)
    .subscribe();
  return () => { if (t) clearTimeout(t); c.removeChannel(ch); };
}

/** Items I published (every status but removed), newest first. */
export type MyItem = {
  id: number; title: string; status: 'draft' | 'pending_review' | 'active' | 'paused' | 'rejected' | 'removed';
  price_agorot: number; price_unit: string; views: number; created_at: string;
  city: string; cover: string | null;
};
export async function myItems(uid: string): Promise<MyItem[]> {
  const { data, error } = await sb().from('items')
    .select('id, title, status, price_agorot, price_unit, views, created_at, cities(name_he), item_photos(storage_path, media_type, sort)')
    .eq('owner_id', uid).neq('status', 'removed').order('created_at', { ascending: false });
  if (error) throw new Error('לא הצלחנו לטעון את הפריטים שלך.');
  type Row = Omit<MyItem, 'city' | 'cover'> & { cities: { name_he: string } | { name_he: string }[] | null; item_photos: { storage_path: string; media_type: string; sort: number }[] | null };
  return ((data ?? []) as unknown as Row[]).map(r => {
    const c = Array.isArray(r.cities) ? r.cities[0] : r.cities;
    const img = (r.item_photos ?? []).filter(p => p.media_type === 'image').sort((a, b) => a.sort - b.sort)[0];
    return { id: r.id, title: r.title, status: r.status, price_agorot: r.price_agorot, price_unit: r.price_unit, views: r.views, created_at: r.created_at,
      city: c?.name_he ?? '', cover: img ? mediaUrl(img.storage_path) : null };
  });
}
/** Pause, resume or remove one of my items; the cached pages refresh right away. */
export async function setItemStatus(id: number, status: 'active' | 'paused' | 'removed') {
  const { error } = await sb().from('items').update({ status }).eq('id', id);
  if (error) throw new Error(error.message.includes('לאמת') ? error.message : 'לא הצלחנו לעדכן את הפריט. נסו שוב.');
  const { data: { session } } = await sb().auth.getSession();
  if (session) fetch('/api/refresh', { method: 'POST', headers: { authorization: `Bearer ${session.access_token}` } }).catch(() => {});
}

export type Note = { id: number; event: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string };
export async function myNotes(): Promise<Note[]> {
  const { data } = await sb().from('notifications').select('id, event, title, body, link, read_at, created_at')
    .order('created_at', { ascending: false }).limit(30);
  return (data ?? []) as Note[];
}
export const markNotesRead = async () => {
  const { data: { session } } = await sb().auth.getSession();
  if (!session) return;
  await sb().from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).eq('user_id', session.user.id);
};

// ---------------------------------------------------------------------------
// Favorites ("פריטים שאהבתי"), kept in the database so they follow the account
// ---------------------------------------------------------------------------
export async function loadFavs(): Promise<number[]> {
  const { data, error } = await sb().from('favorites').select('item_id').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(r => Number(r.item_id));
}
export async function addFav(id: number) {
  const { error } = await sb().from('favorites').upsert({ item_id: id }, { onConflict: 'user_id,item_id', ignoreDuplicates: true });
  if (error) throw error;
}
export async function removeFav(id: number) {
  const { error } = await sb().from('favorites').delete().eq('item_id', id);
  if (error) throw error;
}
