// Owner and renter badges. Every badge is earned only from rentals made through 4Rent (the database
// counts bookings on the site), so the reputation stays here and is worth coming back for.
// Pure functions: the item page shows the earned ones, the owner's area also shows the next one.
import type { Item } from './data';

export type BadgeStats = {
  rentals: number;                 // paid / picked up / completed bookings as owner
  ratingAvg: number | null;
  ratingCount: number;
  responseMin: number | null;      // typical minutes to answer a request
};

/** The badge numbers of a listing's owner, as search_items returns them. */
export const badgeStatsOf = (it: Pick<Item, 'ownerRentals' | 'ownerRating' | 'ownerRatingCount' | 'ownerResponseMin'>): BadgeStats => ({
  rentals: it.ownerRentals ?? 0, ratingAvg: it.ownerRating ?? null, ratingCount: it.ownerRatingCount ?? 0, responseMin: it.ownerResponseMin ?? null,
});

export type Badge = { id: 'rentals5' | 'rentals15' | 'rated' | 'fast'; label: string; icon: string; hint: string };

const BADGES: (Badge & { has: (s: BadgeStats) => boolean })[] = [
  { id: 'rentals15', label: '15 השכרות באתר', icon: 'award', hint: '15 השכרות שהתקיימו דרך 4Rent',
    has: s => s.rentals >= 15 },
  { id: 'rentals5', label: '5 השכרות באתר', icon: 'check', hint: '5 השכרות שהתקיימו דרך 4Rent',
    has: s => s.rentals >= 5 },
  { id: 'rated', label: 'דירוג 4.8 ומעלה', icon: 'star', hint: 'דירוג ממוצע של 4.8 לפחות, מ-3 ביקורות ומעלה',
    has: s => s.ratingCount >= 3 && (s.ratingAvg ?? 0) >= 4.8 },
  { id: 'fast', label: 'עונה תוך שעה', icon: 'clock', hint: 'בדרך כלל עונה לבקשות תוך שעה',
    has: s => s.rentals >= 1 && s.responseMin !== null && s.responseMin <= 60 },
];

/** The badges an owner has, strongest first (15 rentals hides 5 rentals). */
export function earnedBadges(s: BadgeStats): Badge[] {
  const got = BADGES.filter(b => b.has(s));
  return got.filter(b => !(b.id === 'rentals5' && got.some(x => x.id === 'rentals15'))).map(({ has: _, ...b }) => b);
}

/** The next badge to aim for and what is missing, in the owner's words. Null when none is close. */
export function nextBadge(s: BadgeStats): { badge: Badge; missing: string } | null {
  const pick = (id: Badge['id']) => { const { has: _, ...b } = BADGES.find(x => x.id === id)!; return b; };
  const left = (n: number) => (n === 1 ? 'עוד השכרה אחת' : `עוד ${n} השכרות`);
  if (s.rentals < 5) return { badge: pick('rentals5'), missing: left(5 - s.rentals) };
  if (s.rentals < 15) return { badge: pick('rentals15'), missing: left(15 - s.rentals) };
  if (s.ratingCount < 3) return { badge: pick('rated'), missing: s.ratingCount === 2 ? 'עוד ביקורת אחת' : `עוד ${3 - s.ratingCount} ביקורות` };
  return null;
}

// Renter reputation: the same idea for renters, so owners can say yes faster to someone with a
// record on the site (renter_records / my_renter_summary, migration 21).
export type RenterRecord = { rentals: number; ratingAvg: number | null; ratingCount: number };
export type RenterBadge = { id: 'renter5' | 'renterRated'; label: string; icon: string; hint: string };

const RENTER_BADGES: (RenterBadge & { has: (r: RenterRecord) => boolean })[] = [
  { id: 'renter5', label: 'שוכר/ת עם 5 השכרות', icon: 'award', hint: '5 השכרות שהתקיימו דרך 4Rent', has: r => r.rentals >= 5 },
  { id: 'renterRated', label: 'דירוג 4.8 ומעלה מהמשכירים', icon: 'star', hint: 'דירוג ממוצע של 4.8 לפחות, מ-3 ביקורות ומעלה',
    has: r => r.ratingCount >= 3 && (r.ratingAvg ?? 0) >= 4.8 },
];

export const renterBadges = (r: RenterRecord): RenterBadge[] => RENTER_BADGES.filter(b => b.has(r)).map(({ has: _, ...b }) => b);

/** The next renter badge and what is missing; null when there is none left. */
export function nextRenterBadge(r: RenterRecord): { badge: RenterBadge; missing: string } | null {
  const pick = (id: RenterBadge['id']) => { const { has: _, ...b } = RENTER_BADGES.find(x => x.id === id)!; return b; };
  if (r.rentals < 5) return { badge: pick('renter5'), missing: 5 - r.rentals === 1 ? 'עוד השכרה אחת' : `עוד ${5 - r.rentals} השכרות` };
  if (r.ratingCount < 3) return { badge: pick('renterRated'), missing: r.ratingCount === 2 ? 'עוד ביקורת אחת' : `עוד ${3 - r.ratingCount} ביקורות` };
  return null;
}

/** One line for the owner about a renter: "3 השכרות באתר · דירוג 4.9". Null before the first rental: nothing to show yet. */
export function renterLine(r: RenterRecord | undefined): string | null {
  if (!r?.rentals) return null;
  const n = r.rentals === 1 ? 'השכרה אחת באתר' : `${r.rentals} השכרות באתר`;
  return r.ratingCount && r.ratingAvg !== null ? `${n} · דירוג ${r.ratingAvg.toFixed(1)} מ-${r.ratingCount === 1 ? 'ביקורת אחת' : `${r.ratingCount} ביקורות`}` : n;
}
