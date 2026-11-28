import type { Metadata } from 'next';
import { OwnerPage } from '@/components/OwnerPage';
import { loadItems } from '@/lib/items';
import { ownerKey } from '@/lib/reviews';

export const revalidate = 60;

export async function generateStaticParams() {
  const { items } = await loadItems();
  return [...new Set(items.map(ownerKey))].map(key => ({ key }));
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  const name = decodeURIComponent(key).split('-')[0];
  return { title: `הפרופיל של ${name} · 4Rent` };
}

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return <OwnerPage ownerKey={decodeURIComponent(key)} />;
}