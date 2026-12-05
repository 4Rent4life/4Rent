'use client';
// Development only: the pickup day screen with made-up bookings (see ../page.tsx).
import type { BookingRow } from '@/lib/booking';
import type { PickupMedia, PickupState } from '@/lib/bookings-client';
import { demoPhotos } from '@/lib/photos';
import { PickupView } from '@/components/booking/PickupPage';

const ME = 'me', THEM = 'them';
const iso = (d: number) => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

export function PickupPreview({ step }: { step: 'open' | 'waiting' | 'handed' }) {
  const photos = demoPhotos('אוהל משפחתי ל-6 אנשים', 500);
  const m = (i: number, who: string): PickupMedia => ({
    id: i, uploader_id: who, storage_path: `x/${i}`, media_type: 'image', created_at: new Date().toISOString(), url: photos[i % photos.length] ?? '',
  });
  const b = {
    id: 0, role: 'renter', status: step === 'handed' ? 'picked_up' : 'paid', first_day: iso(0), last_day: iso(2), units: 3, price_unit: 'day',
    price_agorot: 27000, deposit_agorot: 4050, pay_owner_agorot: 24975, owner_fee_agorot: 2025, request_message: '',
    created_at: new Date().toISOString(), responded_at: null, expires_at: null, cancelled_at: null, paid_at: null, picked_up_at: null, completed_at: null,
    item_id: 1, item_title: 'אוהל משפחתי ל-6 אנשים', item_cover_path: null, item_city: 'פתח תקווה',
    other_id: THEM, other_first_name: 'אורי', other_avatar_path: null, other_read_at: null,
    last_message: null, last_message_at: null, last_message_mine: null, unread: 0,
  } as BookingRow;
  const p: PickupState = {
    ownerOk: step === 'open' ? new Date().toISOString() : new Date().toISOString(),
    renterOk: step === 'open' ? null : new Date().toISOString(),
    paySent: null, payReceived: null,
    media: [m(0, ME), m(1, ME), m(2, THEM)],
  };
  return <PickupView b={b} p={p} uid={ME} err="" load={() => {}} demo />;
}
