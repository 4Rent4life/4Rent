// Fees: 7.5% from each side (15% total), VAT included — 4Rent absorbs it.
// Same rounding as public.compute_fees() in the database (whole agorot).
import type { PriceUnit } from './data';

export const FEE = 0.075;
/** Every third rental between the same renter and owner (3rd, 6th, 9th...): 5% from each side
 *  (public.create_booking). */
export const LOYAL_FEE = 0.05;
export const feeRate = (pastRentalsWithOwner: number) => ((pastRentalsWithOwner + 1) % 3 === 0 ? LOYAL_FEE : FEE);

export function split(price: number, rate = FEE) {
  const renterFee = Math.round(price * rate * 100) / 100;
  const ownerFee = renterFee;
  const deposit = renterFee + ownerFee;     // paid on the site
  const rest = price - ownerFee;            // paid to the owner at pickup
  return { renterFee, ownerFee, deposit, rest, total: deposit + rest, net: rest };
}

/** What renters see per unit: the owner's price with the renter's 7.5% operating fee already inside,
 *  so the price on the card is the price they pay (₪600 → ₪645). */
export const renterPrice = (ownerPrice: number) => ownerPrice + Math.round(ownerPrice * FEE * 100) / 100;

/** The price on cards and filters: renterPrice rounded UP to a whole shekel (₪48.38 → ₪49).
 *  The renter pays the exact amount, so the difference shows as "עיגול לטובתך" at checkout. */
export const listPrice = (ownerPrice: number) => Math.ceil(Math.round(renterPrice(ownerPrice) * 100) / 100 - 1e-9);

// How many price units a date span costs (same as public.price_units()).
export function priceUnits(unit: PriceUnit, days: number) {
  if (unit === 'day') return Math.max(days, 1);
  if (unit === 'week') return Math.max(Math.ceil(days / 7), 1);
  return 1;
}

/** What the owner's price comes to for a span of days (same as public.booking_price()):
 *  day items with a weekly price pay the weekly price per full week, and the leftover
 *  days never cost more than one more week. */
export function bookingPrice(it: { ownerPrice: number; ownerWeekPrice?: number; unit: PriceUnit }, days: number) {
  const d = Math.max(days, 1);
  if (it.unit === 'day' && it.ownerWeekPrice && d >= 7) {
    return Math.floor(d / 7) * it.ownerWeekPrice + Math.min((d % 7) * it.ownerPrice, it.ownerWeekPrice);
  }
  return it.ownerPrice * priceUnits(it.unit, d);
}

// Whole shekels stay whole (₪90); otherwise show agorot (₪67.50).
export function ils(n: number) {
  const v = Math.round(n * 100) / 100;
  const whole = Number.isInteger(v);
  return '₪' + v.toLocaleString('he-IL', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
}

export const kViews = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'K' : String(n));
