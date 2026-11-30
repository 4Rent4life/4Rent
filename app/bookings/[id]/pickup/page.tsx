import type { Metadata } from 'next';
import { PickupPage } from '@/components/PickupPage';

export const metadata: Metadata = { title: 'יום האיסוף · 4Rent', robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PickupPage id={Number(id)} />;
}
