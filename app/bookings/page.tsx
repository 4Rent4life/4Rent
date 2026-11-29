import type { Metadata } from 'next';
import { BookingsPage } from '@/components/BookingsPage';

export const metadata: Metadata = { title: 'ההזמנות שלי · 4Rent', robots: { index: false } };

export default function Page() {
  return <BookingsPage />;
}
