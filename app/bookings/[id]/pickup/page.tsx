// Route /bookings/[id]/pickup: the handover and return documentation (components/handover/HandoverPage.tsx).
import type { Metadata } from 'next';
import { HandoverPage } from '@/components/handover/HandoverPage';

export const metadata: Metadata = { title: 'מסירה והחזרה · 4Rent', robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HandoverPage id={Number(id)} />;
}
