'use client';
// "הפרופיל של ..." on the item page: the owner's photo, stats (rating, rentals, joined,
// how fast they answer), the badges earned from rentals through 4Rent, and a link to their
// profile page.
import Link from 'next/link';
import { badgeStatsOf, earnedBadges } from '@/lib/badges';
import type { Item } from '@/lib/data';
import { isDemoItem } from '@/lib/photos';
import { ownerHref } from '@/lib/reviews';
import { Icon } from '@/components/ui/Icon';
import { BadgeChips } from '@/components/ui/BadgeChips';

const joinedText = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { month: 'short', year: 'numeric' });
const answerText = (min: number | null | undefined, fast?: boolean) =>
  min === null || min === undefined ? (fast ? 'בדרך כלל עונה תוך שעה' : '') : min <= 60 ? 'בדרך כלל עונה תוך שעה' : min <= 240 ? 'עונה תוך כמה שעות' : 'עונה תוך יום';

export function OwnerCard({ it }: { it: Item }) {
  const badges = isDemoItem(it) ? [] : earnedBadges(badgeStatsOf(it));
  const stats = [
    it.ownerRatingCount ? `${(it.ownerRating ?? 0).toFixed(1)} ★` : '',
    it.ownerRentals ? (it.ownerRentals === 1 ? 'השכרה אחת' : `${it.ownerRentals} השכרות`) : '',
    it.ownerJoined ? `באתר מ${joinedText(it.ownerJoined)}` : '',
    badges.some(b => b.id === 'fast') ? '' : answerText(it.ownerResponseMin, it.fast),
  ].filter(Boolean);
  // no "·" right after a symbol: "5.0 ★ באתר מ..." (a dot only between two plain texts)
  const statsLine = stats.reduce((line, s, i) => i === 0 ? s : `${line}${line.endsWith('★') ? ' ' : ' · '}${s}`, '');
  return (
    <Link href={ownerHref(it)} className="owner-card-lg">
      <span className="avatar" aria-hidden="true">{it.ownerAvatar
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={it.ownerAvatar} alt="" />
        : it.ownerFirstName.slice(0, 1)}</span>
      <div>
        <b className="owner-link">הפרופיל של {it.ownerFirstName}</b>
        {statsLine && <span className="owner-stats">{statsLine}</span>}
        <BadgeChips badges={badges} />
        {(it.ownerVerified || it.ownerTrusted) && (
          <span>
            {it.ownerVerified && <span title="המייל אומת בקוד."><Icon name="shield" />מאומת</span>}
            {it.ownerVerified && it.ownerTrusted && ' · '}
            {it.ownerTrusted && <span title="משכיר עם 20+ השכרות ודירוג גבוה."><Icon name="award" />משכיר אמין</span>}
          </span>
        )}
      </div>
      <Icon name="chev-l" className="go" />
    </Link>
  );
}
