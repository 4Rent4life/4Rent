import type { Metadata } from 'next';
import { OwnerPage } from '@/components/OwnerPage';
import { loadItems } from '@/lib/items';
import { isUserId, ownerKey } from '@/lib/reviews';

export const revalidate = 60;

export async function generateStaticParams() {
  const { items } = await loadItems();
  return [...new Set(items.map(ownerKey))].map(key => ({ key }));
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const key = decodeURIComponent((await params).key);
  const { items } = await loadItems();
  const name = items.find(it => ownerKey(it) === key)?.ownerFirstName ?? (isUserId(key) ? '' : key.split('-')[0]);
  return { title: name ? `הפרופיל של ${name} · 4Rent` : 'פרופיל · 4Rent' };
}

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return <OwnerPage ownerKey={decodeURIComponent(key)} />;
}