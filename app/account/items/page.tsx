import type { Metadata } from 'next';
import { BookingsPage } from '@/components/BookingsPage';

export const metadata: Metadata = { title: 'המודעות שלי · 4Rent' };

export default function Page() {
  return <BookingsPage view="items" />;
}