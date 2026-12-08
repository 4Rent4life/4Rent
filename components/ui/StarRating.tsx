// Five stars filled to the rating (4.6 fills four and a bit more than half of the fifth), like a shop's
// product list. Only draws the stars; the score and the review count are written next to it.
export function StarRating({ score }: { score: number }) {
  const pct = Math.max(0, Math.min(100, (score / 5) * 100));
  return <span className="star-rate" style={{ '--fill': `${pct}%` } as React.CSSProperties} role="img" aria-label={`דירוג ${score.toFixed(1)} מתוך 5`} />;
}
