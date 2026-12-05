'use client';
// Top of "המודעות שלי": what renting through 4Rent brought the owner (money, money on the
// way, views, hearts), their badges and the next badge to earn. A number shows only once
// there is something to count (no ₪0 tiles), and the whole block waits for real data.
import { earnedBadges, nextBadge } from '@/lib/badges';
import type { ItemStats, OwnerSummary } from '@/lib/insights';
import { BadgeChips } from '@/components/ui/BadgeChips';
import { Icon } from '@/components/ui/Icon';

const ils = (n: number) => `₪${Math.round(n).toLocaleString('he-IL')}`;

export function OwnerTotals({ summary, stats }: { summary: OwnerSummary | null; stats: Map<number, ItemStats> }) {
  if (!summary) return null;
  const all = [...stats.values()];
  const upcoming = all.reduce((a, r) => a + r.upcoming_agorot, 0) / 100;
  const viewsWeek = all.reduce((a, r) => a + r.views_week, 0);
  const hearts = all.reduce((a, r) => a + r.favorites, 0);
  const tiles = [
    { n: summary.earned, text: ils(summary.earned), label: 'הרווחת מהשכרות דרך 4Rent', hot: true },
    { n: upcoming, text: ils(upcoming), label: 'בדרך אליך מהזמנות שאושרו' },
    { n: viewsWeek, text: viewsWeek.toLocaleString('he-IL'), label: 'צפיות בפריטים שלך השבוע' },
    { n: hearts, text: hearts.toLocaleString('he-IL'), label: 'שמרו את הפריטים שלך' },
  ].filter(t => t.n > 0);
  const badges = earnedBadges(summary);
  const next = summary.rentals > 0 ? nextBadge(summary) : null;   // badges start to matter after the first rental
  if (!tiles.length && !badges.length && !next) return null;
  return (
    <section className="ins-totals" aria-labelledby="insTotals">
      <h2 id="insTotals" className="sr-only">הסיכום שלך</h2>
      {tiles.length > 0 && (
        <ul className="acc-tiles ins-tiles">
          {tiles.map(t => <li key={t.label} className={`acc-tile${t.hot ? ' hot' : ''}`}><b>{t.text}</b><span>{t.label}</span></li>)}
        </ul>
      )}
      {(badges.length > 0 || next) && (
        <div className="ins-badges">
          {badges.length > 0 && <div><b>התגים שלך</b><BadgeChips badges={badges} /></div>}
          {next && (
            <p className="ins-next"><Icon name={next.badge.icon} /><span>{next.missing} לתג <b>{next.badge.label}</b>.</span></p>
          )}
          <p className="hint-sm">התגים מופיעים לשוכרים בעמוד הפריט ובפרופיל שלך. הם נספרים רק מהשכרות דרך 4Rent{summary.repeatRenters > 0 ? `, ${summary.repeatRenters === 1 ? 'ושוכר אחד כבר חזר' : `ו-${summary.repeatRenters} שוכרים כבר חזרו`} אליך` : ''}.</p>
        </div>
      )}
    </section>
  );
}
