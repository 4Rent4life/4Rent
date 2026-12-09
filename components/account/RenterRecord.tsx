'use client';
// Personal area, the renter's side: their record on the site (rentals and rating as a renter),
// their badges and the next one. Owners see the same record when this renter sends a request.
// Hidden until the first rental.
import { useEffect, useState } from 'react';
import { nextRenterBadge, renterBadges, renterLine, type RenterRecord as Rec } from '@/lib/badges';
import { loadMyRecord } from '@/lib/renter';
import { useStore } from '@/lib/store';
import { BadgeChips } from '@/components/ui/BadgeChips';
import { Icon } from '@/components/ui/Icon';

export function RenterRecord() {
  const uid = useStore().user?.id;
  const [r, setR] = useState<Rec | null>(null);
  useEffect(() => { if (uid) loadMyRecord(uid).then(setR, () => {}); }, [uid]);
  if (!r?.rentals) return null;
  const next = nextRenterBadge(r);
  return (
    <section className="ins-badges acc-renter" aria-labelledby="accRenter">
      <div>
        <b id="accRenter">הרקורד שלך כשוכר/ת</b>
        <span className="acc-renter-line">{renterLine(r)}</span>
        <BadgeChips badges={renterBadges(r)} />
      </div>
      {next && <p className="ins-next"><Icon name={next.badge.icon} /><span>{next.missing} לתג <b>{next.badge.label}</b>.</span></p>}
      <p className="hint-sm">משכירים רואים את זה כשמגיעה מכם בקשה, וזה עוזר להם לאשר מהר. נספרות רק השכרות שהתקיימו דרך 4Rent.</p>
    </section>
  );
}
