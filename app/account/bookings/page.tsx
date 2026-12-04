// Route /account/bookings: renders BookingsPage (components/booking/BookingsPage.tsx).
import type { Metadata } from 'next';
import { BookingsPage } from '@/components/booking/BookingsPage';

export const metadata: Metadata = { title: 'ההזמנות שלי · 4Rent' };

export default function Page() {
  return <BookingsPage view="bookings" />;
}