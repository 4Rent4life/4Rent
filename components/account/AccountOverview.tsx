'use client';
// /account: the overview (requests waiting for me, live rentals, my listings and their views,
// my record and savings as a renter).
import Link from 'next/link';
import { useMemo } from 'react';
import { isOpen } from '@/lib/booking';
import { useStore } from '@/lib/store';
import { BkList } from '@/components/booking/BookingsPage';
import { useMineCtx } from '@/components/booking/useMine';
import { useRenterRecords } from '@/components/booking/useRenterRecords';
import { Icon } from '@/components/ui/Icon';
import { RenterRecord } from './RenterRecord';

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
export function AccountOverview() {
  const s = useStore();
  const { rows, items, mine, err, load } = useMineCtx();
  const u = s.user!;
  const waiting = mine.owner.filter(r => r.status === 'requested');
  const records = useRenterRecords(waiting);
  const myOpen = mine.renter.filter(r => r.status === 'requested').length;
  const live = (rows ?? []).filter(r => ['approved', 'paid', 'picked_up'].includes(r.status)).length;
  const listed = (items ?? []).filter(i => i.status === 'active');
  const views = listed.reduce((a, i) => a + i.views, 0);
  const recent = useMemo(() => [...(rows ?? [])]
    .filter(r => isOpen(r.status) && !(r.role === 'owner' && r.status === 'requested'))
    .sort((a, b) => Date.parse(b.last_message_at ?? b.created_at) - Date.parse(a.last_message_at ?? a.created_at))
    .slice(0, 3), [rows]);
  const n = (v: number | null) => (v === null ? '–' : v.toLocaleString('he-IL'));
  const ready = !!rows && !!items;

  const tiles = [
    { href: '/account/bookings', n: ready ? waiting.length : null, label: 'בקשות שמחכות לתשובה', hot: waiting.length > 0 },
    { href: '/account/bookings', n: ready ? live : null, label: 'השכרות מאושרות' },
    { href: '/account/chats', n: ready ? s.chatUnread : null, label: 'הודעות שלא נקראו', hot: s.chatUnread > 0 },
    { href: '/account/items', n: ready ? listed.length : null, label: 'מודעות באתר' },
    { href: '/account/items', n: ready ? views : null, label: 'צפיות במודעות' },
    { href: '/account/favorites', n: s.favs.size, label: 'פריטים שאהבתי' },
  ];
  return (
    <>
      <div className="bk-head"><h1>שלום, {u.first}</h1></div>
      {err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>}
      <ul className="acc-tiles">
        {tiles.map(t => (
          <li key={t.label}>
            <Link href={t.href} className={`acc-tile${t.hot ? ' hot' : ''}`} aria-busy={t.n === null || undefined}>
              <b>{n(t.n)}</b><span>{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      {waiting.length > 0 && (
        <>
          <BkList title={waiting.length === 1 ? 'בקשה אחת מחכה לתשובה' : `${waiting.length} בקשות מחכות לתשובה`} rows={waiting.slice(0, 3)} records={records} />
          <p className="acc-more"><Link href="/account/bookings" className="link-btn">לאישור או דחייה בהזמנות שלי</Link></p>
        </>
      )}
      {recent.length > 0 && <BkList title="פעילות אחרונה" rows={recent} />}
      <RenterRecord />
      {ready && !rows!.length && !myOpen && (
        <div className="acc-cta">
          <div>
            <h2>{items!.length ? 'עוד אין הזמנות' : 'מתחילים כאן'}</h2>
            <p>{items!.length ? 'כשמישהו יבקש לשכור פריט שלך, או כשתשלחו בקשה לשכור, זה יופיע כאן.' : 'אפשר לחפש משהו לשכור באזור, או לפרסם פריט שעומד בבית ומחכה לשימוש.'}</p>
          </div>
          <div className="acc-cta-btns">
            <Link href="/#items" className="btn-ghost sm"><Icon name="search" />חיפוש פריטים</Link>
            <button type="button" className="btn-primary sm" onClick={() => s.open('publish', true)}><Icon name="plus" />פרסום פריט</button>
          </div>
        </div>
      )}
    </>
  );
}
