'use client';
// Development only: the handover page with made-up bookings (see ../page.tsx). Steps:
// open (my documentation, the other side already sent), sent (mine sent, waiting), return
// (the item is out; I am the owner documenting the return), done (both records).
import type { BookingRow } from '@/lib/booking';
import type { Report } from '@/lib/handover';
import type { HandoverMedia } from '@/lib/handover-media';
import { demoPhotos } from '@/lib/photos';
import { HandoverView } from '@/components/handover/HandoverView';

const ME = 'me', THEM = 'them';
const iso = (d: number) => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
export type PreviewStep = 'open' | 'sent' | 'return' | 'done';

export function PickupPreview({ step }: { step: PreviewStep }) {
  const photos = demoPhotos('אוהל משפחתי ל-6 אנשים', 500);
  const now = new Date().toISOString();
  const m = (i: number, who: string, stage: 'pickup' | 'return' = 'pickup'): HandoverMedia => ({
    id: i + (stage === 'return' ? 10 : 0), uploader_id: who, storage_path: `x/${i}`, media_type: 'image', created_at: now,
    url: photos[i % photos.length] ?? '', taken_at: now, lat: 32.0853, lon: 34.7818,
  });
  const owner = step === 'return' || step === 'done';
  const b = {
    id: 0, role: owner ? 'owner' : 'renter', status: step === 'return' ? 'picked_up' : step === 'done' ? 'completed' : 'paid',
    first_day: iso(owner ? -3 : 0), last_day: iso(owner ? 0 : 2), units: 3, price_unit: 'day',
    price_agorot: 27000, deposit_agorot: 4050, pay_owner_agorot: 24975, owner_fee_agorot: 2025, request_message: '',
    created_at: now, responded_at: null, expires_at: null, cancelled_at: null, paid_at: null, picked_up_at: null, completed_at: null,
    item_id: 1, item_title: 'אוהל משפחתי ל-6 אנשים', item_cover_path: null, item_city: 'פתח תקווה',
    other_id: THEM, other_first_name: 'אורי', other_avatar_path: null, other_read_at: null,
    last_message: null, last_message_at: null, last_message_mine: null, unread: 0, i_reviewed: false,
  } as BookingRow;
  const r = (stage: 'pickup' | 'return', who: string, extra: Partial<Report> = {}): Report => ({
    stage, side: (who === ME) === owner ? 'owner' : 'renter', user_id: who, checks: ['photos', 'works', 'parts', 'return_plan', 'compared', 'parts_counted', 'handed_back', 'parts_back'],
    note: null, no_media: false, outcome: null, submitted_at: now, answer: null, answer_note: null, answered_at: null, ...extra,
  });
  const done = { answer: 'approved' as const, answered_at: now };
  const reports: Report[] = step === 'open' ? [r('pickup', THEM, { note: 'שריטה קטנה בצד ימין, הייתה גם קודם' })]
    : step === 'sent' ? [r('pickup', ME)]
    : step === 'return' ? [r('pickup', ME, done), r('pickup', THEM, done)]
    : [r('pickup', ME, done), r('pickup', THEM, done),
       r('return', ME, { outcome: 'issue', note: 'חסר נרתיק', answer: 'disputed', answer_note: 'הנרתיק הוחזר בתוך התיק', answered_at: now }),
       r('return', THEM, { no_media: true, ...done })];
  return <HandoverView b={b} uid={ME} err="" load={() => {}} demo
    data={{ reports, marks: { sent: null, received: null },
      media: { pickup: step === 'open' ? [m(2, THEM)] : [m(0, ME), m(1, ME), m(2, THEM)], return: step === 'done' ? [m(3, ME, 'return')] : [] } }} />;
}
