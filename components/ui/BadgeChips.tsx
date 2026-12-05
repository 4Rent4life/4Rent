// Badges as small chips: the owner's (item page, owner page, "המודעות שלי") and the renter's
// (personal area). Which badges exist and when they are earned: lib/badges.ts.
import type { Badge, RenterBadge } from '@/lib/badges';
import { Icon } from './Icon';

export function BadgeChips({ badges }: { badges: (Badge | RenterBadge)[] }) {
  if (!badges.length) return null;
  return (
    <ul className="obadges" aria-label="תגים">
      {badges.map(b => <li key={b.id} className={`obadge b-${b.id}`} title={b.hint}><Icon name={b.icon} />{b.label}</li>)}
    </ul>
  );
}
