'use client';
// "מושכר על ידי ..." on the item page: the owner's photo, stats (rating, rentals, joined,
// how fast they answer) and badges, linking to their profile page.
import Link from 'next/link';
import type { Item } from '@/lib/data';
import { ownerHref } from '@/lib/reviews';
import { Icon } from '@/components/ui/Icon';

const joinedText = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });
const answerText = (min: number | null | undefined, fast?: boolean) =>
  min === null || min === undefined ? (fast ? 'עונה תוך שעה' : '') : min <= 60 ? 'עונה תוך שעה' : min <= 240 ? 'עונה תוך כמה שעות' : 'עונה תוך יום';

export function OwnerCard({ it }: { it: Item }) {
  const stats = [
    it.ownerRatingCount ? `${(it.ownerRating ?? 0).toFixed(1)} ★` : '',
    it.ownerRentals ? (it.ownerRentals === 1 ? 'השכרה אחת' : `${it.ownerRentals} השכרות`) : '',
    it.ownerJoined ? `באתר מ${joinedText(it.ownerJoined)}` : '',
    answerText(it.ownerResponseMin, it.fast),
  ].filter(Boolean);
  return (
    <Link href={ownerHref(it)} className="owner-card-lg">
      <span className="avatar" aria-hidden="true">{it.ownerAvatar
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={it.ownerAvatar} alt="" />
        : it.ownerFirstName.slice(0, 1)}</span>
      <div>
        <b>מושכר על ידי {it.ownerFirstName}</b>
        {stats.length > 0 && <span className="owner-stats">{stats.join(' · ')}</span>}
        <span>
          {it.ownerVerified && <><Icon name="shield" />מאומת · </>}
          {it.ownerTrusted && <><Icon name="award" />משכיר אמין · </>}
          לפרופיל ולביקורות
        </span>
      </div>
      <Icon name="chev-l" className="go" />
    </Link>
  );
}
