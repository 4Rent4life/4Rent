import type { Metadata } from 'next';
import { BookingPage } from '@/components/BookingPage';

export const metadata: Metadata = { title: 'הזמנה · 4Rent', robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookingPage id={Number(id)} />;
}
