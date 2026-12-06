// Booking popups (lib/booking-events.ts).
import { describe, expect, it } from 'vitest';
import type { BookingRow } from '@/lib/booking';
import { newEvents } from '@/lib/booking-events';

const row = (id: number, role: 'owner' | 'renter', status: BookingRow['status'], extra: Partial<BookingRow> = {}) =>
  ({ id, role, status, first_day: '2026-12-10', last_day: '2026-12-11', item_title: 'אוהל', other_first_name: 'דנה', i_reviewed: false, ...extra }) as BookingRow;

describe('newEvents', () => {
  it('the first time only remembers', () => {
    const r = newEvents([row(1, 'renter', 'approved')], null);
    expect(r.events).toEqual([]);
    expect(r.next).toEqual({ 1: 'approved' });
  });
  it('the renter hears when the owner approved', () =>
    expect(newEvents([row(1, 'renter', 'approved')], { 1: 'requested' }).events[0].title).toContain('אישר'));
  it('the owner does not get a popup for their own approval', () =>
    expect(newEvents([row(1, 'owner', 'approved')], { 1: 'requested' }).events).toEqual([]));
  it('a new request to me pops even though it was never seen', () =>
    expect(newEvents([row(2, 'owner', 'requested')], {}).events).toHaveLength(1));
  it('the end of a rental asks to rate, unless I already did', () => {
    expect(newEvents([row(3, 'owner', 'completed')], { 3: 'picked_up' }).events[0].cta.href).toBe('/bookings/3#review-3');
    expect(newEvents([row(3, 'owner', 'completed', { i_reviewed: true })], { 3: 'picked_up' }).events).toEqual([]);
  });
});
