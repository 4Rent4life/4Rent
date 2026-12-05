'use client';
// Personal area overview, the renter's side: how much renting saved this year (an estimate from
// the new prices owners gave; hidden when there is none), the renter's record on the site, their
// badges and the next one. Owners see the same record when this renter sends a request.
import { useEffect, useState } from 'react';
import { nextRenterBadge, renterBadges, renterLine } from '@/lib/badges';
import { ils } from '@/lib/money';
import { useStore } from '@/lib/store';
import { loadRenterSummary, type RenterSummary } from '@/lib/renter';
import { BadgeChips } from '@/components/ui/BadgeChips';
import { Icon } from '@/components/ui/Icon';

export function RenterRecord() {
  const uid = useStore().user?.id;
  const [r, setR] = useState<RenterSummary | null>(null);
  useEffect(() => { if (uid) loadRenterSummary(uid).then(setR, () => {}); }, [uid]);
  if (!r || (!r.rentals && !r.saved)) return null;
  const next = nextRenterBadge(r);
  return (
    <section className="ins-badges acc-renter" aria-labelledby="accRenter">
      {r.saved > 0 && (
        <p className="acc-saved">
          <b>חסכת כ-{ils(Math.round(r.saved))} השנה</b>
          <span>לעומת קנייה של הפריטים חדשים. <strong>הערכה בלבד</strong>, לפי המחיר של פריט חדש שהמשכירים ציינו ב{r.savedRentals === 1 ? 'השכרה אחת' : `-${r.savedRentals} השכרות`} שלך.</span>
        </p>
      )}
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
