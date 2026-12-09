// How an item's rating is shown on cards and the map: "4.6 (12)" once it has at least three
// reviews, "חדש" before that (one or two reviews say little about an item). The rating itself
// is calculated elsewhere and never changes here.
export const MIN_REVIEWS_SHOWN = 3;

/** The score and review count to show, or null when the item is still "new". */
export function shownRating(it: { rating: number | null; reviews: number }): { score: string; n: number } | null {
  return it.rating !== null && it.reviews >= MIN_REVIEWS_SHOWN ? { score: it.rating.toFixed(1), n: it.reviews } : null;
}
