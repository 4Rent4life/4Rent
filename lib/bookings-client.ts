'use client';
// Browser side of the booking flow: calls to our API routes (which add the
// emails) and to the database directly for reads, plus live updates.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { isoDay as iso, type BookingRow, type ChatMessage } from './booking';
import { mediaUrl, supabase } from './items';
import { SAMPLE_BOOKINGS, SAMPLE_CONTACT, SAMPLE_ITEMS, sampleMe, sampleMessages } from './sample';

const sb = () => {
  const c = supabase();
  if (!c) throw new Error('ההזמנות לא זמינות כרגע. נסו שוב מאוחר יותר.');
  return c;
};

/** A fresh access token. A phone that slept keeps an expired one in memory (the auto refresh
 *  pauses in the background), and the server would answer "not signed in": refresh first. */
async function freshToken(force = false): Promise<string | null> {
  const c = sb();
  const { data: { session } } = await c.auth.getSession();
  if (!session) return null;
  if (!force && (session.expires_at ?? 0) * 1000 - Date.now() > 60e3) return session.access_token;
  const { data } = await c.auth.refreshSession();
  return data.session?.access_token ?? null;
}

async function call<T>(path: string, body: object, keepalive = false): Promise<T> {
  const send = async (force: boolean) => {
    const token = await freshToken(force);
    if (!token) throw new Error('צריך להתחבר קודם');
    return fetch(path, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body), keepalive,
    });
  };
  let r = await send(false);
  if (r.status === 401) r = await send(true);   // the token was refused: refresh once and try again
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error || 'משהו השתבש אצלנו. בדקו את החיבור ונסו שוב בעוד רגע.');
  return j as T;
}

// every listener gets its own channel: two listeners on one channel name make supabase-js throw
const uniq = () => Math.random().toString(36).slice(2, 10);


export const requestBooking = (itemId: number, start: Date, end: Date, message: string) =>
  call<{ id: number }>('/api/bookings', { itemId, start: iso(start), end: iso(end), message, terms: true });   // only after the terms checkbox
// approving is only offered after the rental terms checkbox (ApproveDialog), so it carries terms: true
export const setBookingStatus = (id: number, to: string) => call<{ ok: true; status: string }>(`/api/bookings/${id}/status`, { to, terms: to === 'approved' });
/** After "I don't agree": the staff get one email about it (the answer itself is already saved). */
export const tellDispute = (id: number) => call<{ ok: boolean }>(`/api/bookings/${id}/dispute`, {}, true).catch(() => null);   // keepalive: still goes out if the person leaves the page right away
export const sendMessage = (id: number, body: string) => call<ChatMessage>(`/api/bookings/${id}/messages`, { body });

export async function myBookings(id?: number): Promise<BookingRow[]> {
  if (sampleMe()) return SAMPLE_BOOKINGS.filter(b => !id || b.id === id);
  const { data, error } = await sb().rpc('my_bookings', id ? { p_booking_id: id } : {});
  if (error) throw new Error('לא הצלחנו לטעון את ההזמנות. נסו לרענן.');
  return (data ?? []) as BookingRow[];
}

export async function loadMessages(id: number): Promise<ChatMessage[]> {
  if (sampleMe()) return sampleMessages(id);
  const { data, error } = await sb().from('booking_messages').select('id, booking_id, sender_id, body, created_at')
    .eq('booking_id', id).order('created_at').order('id').limit(500);
  if (error) throw new Error('לא הצלחנו לטעון את ההודעות.');
  return (data ?? []) as ChatMessage[];
}

export const markRead = (id: number) => sampleMe() ? Promise.resolve() : sb().rpc('mark_booking_read', { p_booking_id: id }).then(() => {}, () => {});

/** Live updates for one booking: new messages and status / read changes. */
export function watchBooking(id: number, on: { message: (m: ChatMessage) => void; booking: () => void }): () => void {
  const c = supabase();
  if (!c || sampleMe()) return () => {};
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
  if (!c || sampleMe()) return () => {};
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
  week_price_agorot: number | null; deposit_agorot: number | null; description: string;
};
export async function myItems(uid: string): Promise<MyItem[]> {
  if (sampleMe()) return SAMPLE_ITEMS;
  const { data, error } = await sb().from('items')
    .select('id, title, description, status, price_agorot, price_unit, week_price_agorot, deposit_agorot, views, created_at, cities(name_he), item_photos(storage_path, media_type, sort)')
    .eq('owner_id', uid).neq('status', 'removed').order('created_at', { ascending: false });
  if (error) throw new Error('לא הצלחנו לטעון את הפריטים שלך.');
  type Row = Omit<MyItem, 'city' | 'cover'> & { cities: { name_he: string } | { name_he: string }[] | null; item_photos: { storage_path: string; media_type: string; sort: number }[] | null };
  return ((data ?? []) as unknown as Row[]).map(r => {
    const c = Array.isArray(r.cities) ? r.cities[0] : r.cities;
    const img = (r.item_photos ?? []).filter(p => p.media_type === 'image').sort((a, b) => a.sort - b.sort)[0];
    return { id: r.id, title: r.title, description: r.description ?? '', status: r.status, price_agorot: r.price_agorot, price_unit: r.price_unit, views: r.views, created_at: r.created_at,
      week_price_agorot: r.week_price_agorot ?? null, deposit_agorot: r.deposit_agorot ?? null,
      city: c?.name_he ?? '', cover: img ? mediaUrl(img.storage_path) : null };
  });
}
/** Change the price of one of my items. Bookings already made keep the price they were made at. */
/** Pause, resume or remove one of my items; the cached pages refresh right away. */
export async function setItemStatus(id: number, status: 'active' | 'paused' | 'removed') {
  const { error } = await sb().from('items').update({ status }).eq('id', id);
  if (error) throw new Error(error.message.includes('לאמת') ? error.message : 'לא הצלחנו לעדכן את הפריט. נסו שוב.');
  const { data: { session } } = await sb().auth.getSession();
  if (session) fetch('/api/refresh', { method: 'POST', headers: { authorization: `Bearer ${session.access_token}` } }).catch(() => {});
}

export type Note = { id: number; event: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string };
export async function myNotes(): Promise<Note[]> {
  if (sampleMe()) return [
    { id: 1, event: 'booking_update', title: 'עובד של שיין', body: 'השוכר סימן שהעביר לך את התשלום. אם קיבלת, אפשר לאשר בעמוד ההזמנה.', link: '/bookings/9004', read_at: null, created_at: new Date(Date.now() - 5 * 60e3).toISOString() },
    { id: 2, event: 'booking_update', title: 'עובד של שיין', body: 'שני הצדדים אישרו את מצב הפריט. הפריט נמסר.', link: '/bookings/9004', read_at: null, created_at: new Date(Date.now() - 50 * 60e3).toISOString() },
    { id: 3, event: 'booking_request', title: 'אוהל ל-4 אנשים', body: 'נועה רוצה לשכור ב-7.12–8.12', link: '/bookings/9002', read_at: new Date().toISOString(), created_at: new Date(Date.now() - 3 * 3600e3).toISOString() },
    { id: 4, event: 'listing_update', title: 'הפריט שלך באוויר', body: 'מופיעה עכשיו ב״חדש להשכרה״.', link: null, read_at: new Date().toISOString(), created_at: new Date(Date.now() - 26 * 3600e3).toISOString() },
  ];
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
  if (sampleMe()) return [];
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

// ---------------------------------------------------------------------------
// Paying the operating fees (test mode until a payment provider is connected)
// ---------------------------------------------------------------------------
export const paymentsMode = () => (process.env.NEXT_PUBLIC_PAYMENTS_MODE ?? 'off') as 'test' | 'off';
export const payBooking = (id: number) => call<{ ok: boolean; status: string }>(`/api/bookings/${id}/pay`, {});

export type Contact = { role: 'owner' | 'renter'; first_name: string | null; last_name: string | null; phone: string | null; pickup_address: string | null; pickup_notes: string | null };
/** The other side's details, once the operating fees are paid. */
export async function bookingContact(id: number): Promise<Contact | null> {
  if (sampleMe()) return SAMPLE_CONTACT as unknown as Contact;
  const { data, error } = await sb().rpc('get_booking_contact', { p_booking_id: id });
  if (error) return null;
  return ((data as Contact[]) ?? [])[0] ?? null;
}

// ---------------------------------------------------------------------------
// After the handover: the rest of the price, paid directly (record only)
// ---------------------------------------------------------------------------
/** Only the two marks for the rest of the price ("העברתי" / "קיבלתי"), for the booking page. */
export async function loadPaymentMarks(id: number): Promise<{ sent: string | null; received: string | null }> {
  if (sampleMe()) return { sent: new Date(Date.now() - 36e5).toISOString(), received: null };
  const { data } = await sb().from('bookings').select('owner_payment_sent_at, owner_payment_received_at').eq('id', id).maybeSingle();
  return { sent: data?.owner_payment_sent_at ?? null, received: data?.owner_payment_received_at ?? null };
}

/** Renter: "I paid the owner". Owner: "I received it". (The rest of the price never goes through us.) */
export async function markOwnerPayment(id: number) {
  const { error } = await sb().rpc('mark_owner_payment', { p_booking_id: id });
  if (error) throw new Error(error.message || 'לא הצלחנו לשמור. נסו שוב.');
}
