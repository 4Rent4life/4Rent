// Route /owner/[key]: renders OwnerPage (components/item/OwnerPage.tsx).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { OwnerPage } from '@/components/item/OwnerPage';
import { loadItems, supabase } from '@/lib/items';
import { isUserId, ownerKey } from '@/lib/reviews';

export const revalidate = 60;

export async function generateStaticParams() {
  const { items } = await loadItems();
  return [...new Set(items.map(ownerKey))].map(key => ({ key }));
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const key = decodeURIComponent((await params).key);
  const { items } = await loadItems();
  const name = items.find(it => ownerKey(it) === key)?.ownerFirstName ?? '';
  return { title: name ? `הפרופיל של ${name} · 4Rent` : 'פרופיל · 4Rent' };
}

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  // an address that matches nobody is a real "not found" (404), not an empty profile page
  const { items, source } = await loadItems();
  if (!items.some(it => ownerKey(it) === key)) {
    if (!isUserId(key) || source !== 'supabase') notFound();
    const { data } = await supabase()!.from('profiles').select('id').eq('id', key).maybeSingle();
    if (!data) notFound();
  }
  return <OwnerPage ownerKey={key} />;
}