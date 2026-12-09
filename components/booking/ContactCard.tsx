'use client';
// After payment: the other side's name, phone, WhatsApp and the pickup address.
import { useEffect, useState } from 'react';
import { type BookingRow } from '@/lib/booking';
import { fmtPhone } from '@/lib/account';
import { bookingContact, type Contact } from '@/lib/bookings-client';
import { Icon } from '@/components/ui/Icon';

/** Name, phone and pickup address of the other side (after payment). */
export function ContactCard({ b }: { b: BookingRow }) {
  const [c, setC] = useState<Contact | null | undefined>(undefined);
  useEffect(() => { bookingContact(b.id).then(setC); }, [b.id, b.status]);
  if (c === undefined) return <div className="contact-card sk" aria-busy="true" />;
  if (!c) return null;
  const phone = c.phone ? fmtPhone(c.phone) : '';
  const intl = c.phone ? c.phone.replace(/\D/g, '') : '';
  return (
    <div className="contact-card">
      <b>{b.role === 'renter' ? 'בעל הפריט' : 'השוכר'}: {c.first_name} {c.last_name}</b>
      {phone && (
        <span className="cc-row">
          <a href={`tel:+${intl}`}><Icon name="phone" /><bdi dir="ltr">{phone}</bdi></a>
          <a href={`https://wa.me/${intl}`} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" />וואטסאפ</a>
        </span>
      )}
      {c.pickup_address && <span className="cc-row"><Icon name="pin" />{c.pickup_address}{c.pickup_notes ? ` · ${c.pickup_notes}` : ''}</span>}
    </div>
  );
}
