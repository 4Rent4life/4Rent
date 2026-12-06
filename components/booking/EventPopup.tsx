'use client';
// A big popup when something happens with another person in one of my bookings: a new request,
// the owner approved, the renter reserved, a cancellation, the handover, the end of the rental
// (lively, with confetti, asking to rate). Which events and their texts: lib/booking-events.ts.
// Lives in the layout, so it shows on any page; one popup at a time.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { newEvents, type BookingEvent } from '@/lib/booking-events';
import { useStore } from '@/lib/store';
import { read, write } from '@/lib/store/storage';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

const COLOURS = ['#F59A3C', '#23806B', '#E0475B', '#FFC94D', '#2E4870', '#7FC8A9'];

export function EventPopup() {
  const s = useStore();
  const uid = s.user?.id;
  const [queue, setQueue] = useState<BookingEvent[]>([]);
  useEffect(() => {
    if (!uid || !s.bookings) return;
    const key = `seen:${uid}`;
    const { events, next } = newEvents(s.bookings, read<Record<string, string> | null>(key, null));
    write(key, next);
    if (events.length) setQueue(q => [...q, ...events.filter(e => !q.some(x => x.id === e.id))]);
  }, [uid, s.bookings]);

  const e = queue[0];
  const close = () => setQueue(q => q.slice(1));
  return (
    <Modal open={!!e} onClose={close} className={`modal event-pop ${e?.tone ?? ''}`} labelledBy="evTitle">
      {e && (
        <div className="modal-body">
          {e.tone === 'party' && (
            <div className="confetti" aria-hidden="true">
              {Array.from({ length: 18 }, (_, i) => (
                <span key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i % 6) * 0.12}s`, '--c': COLOURS[i % COLOURS.length], '--r': `${(i * 47) % 360}deg` } as React.CSSProperties} />
              ))}
            </div>
          )}
          <span className="ev-ic"><Icon name={e.icon} /></span>
          <h2 id="evTitle" tabIndex={-1} data-autofocus>{e.title}</h2>
          <p>{e.text}</p>
          {e.icon === 'star' && <p className="ev-stars" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <Icon key={i} name="star" />)}</p>}
          <div className="ev-actions">
            <Link href={e.cta.href} className="btn-primary wide" onClick={close}>{e.cta.label}</Link>
            <button type="button" className="link-btn" onClick={close}>{e.tone === 'party' && e.icon === 'star' ? 'אחר כך' : 'סגירה'}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
