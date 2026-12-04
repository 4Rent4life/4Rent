// Operating fees and prices (lib/money.ts). These numbers are business rules (CLAUDE.md):
// 7.5% from each side, VAT included; renters see the owner's price + their 7.5%, rounded up.
// The database computes the same fees in public.compute_fees(); keep both in step.
import { describe, expect, it } from 'vitest';
import { bookingPrice, ils, listPrice, priceUnits, renterPrice, split } from '@/lib/money';

describe('split: the operating fees of a booking', () => {
  it('₪600 → ₪45 from each side, ₪90 paid on the site, ₪555 to the owner at pickup', () => {
    expect(split(600)).toEqual({ renterFee: 45, ownerFee: 45, deposit: 90, rest: 555, total: 645, net: 555 });
  });
  it('rounds each fee to whole agorot', () => {
    const s = split(45);                         // 45 × 7.5% = 3.375
    expect(s.renterFee).toBe(3.38);
    expect(s.deposit).toBe(6.76);
  });
});

describe('prices shown to renters', () => {
  it('include the renter’s 7.5%: owner ₪600 → ₪645', () => {
    expect(renterPrice(600)).toBe(645);
    expect(listPrice(600)).toBe(645);
  });
  it('are rounded UP to a whole shekel on cards (₪48.38 → ₪49)', () => {
    expect(renterPrice(45)).toBe(48.38);
    expect(listPrice(45)).toBe(49);
  });
  it('do not round up a price that is already whole', () => {
    expect(listPrice(200)).toBe(215);
  });
});

describe('priceUnits: how many price units a span of days costs', () => {
  it('day items: one per day, at least one', () => {
    expect(priceUnits('day', 3)).toBe(3);
    expect(priceUnits('day', 0)).toBe(1);
  });
  it('week items: started weeks', () => {
    expect(priceUnits('week', 7)).toBe(1);
    expect(priceUnits('week', 8)).toBe(2);
  });
});

describe('bookingPrice: weekly price for day items (same as public.booking_price)', () => {
  const tent = { ownerPrice: 100, ownerWeekPrice: 500, unit: 'day' as const };
  it('under a week: per day', () => {
    expect(bookingPrice(tent, 6)).toBe(600);
  });
  it('full weeks at the weekly price, leftover days per day', () => {
    expect(bookingPrice(tent, 7)).toBe(500);
    expect(bookingPrice(tent, 10)).toBe(800);
  });
  it('leftover days never cost more than one more week', () => {
    expect(bookingPrice(tent, 13)).toBe(1000);
  });
  it('without a weekly price: per day', () => {
    expect(bookingPrice({ ownerPrice: 100, unit: 'day' }, 10)).toBe(1000);
  });
});

describe('ils: money as text', () => {
  it('whole shekels without agorot, otherwise two digits', () => {
    expect(ils(90)).toBe('₪90');
    expect(ils(67.5)).toBe('₪67.50');
  });
});
