// Route /account/items: renders MyItemsPage (components/account/MyItemsPage.tsx).
import type { Metadata } from 'next';
import { MyItemsPage } from '@/components/account/MyItemsPage';

export const metadata: Metadata = { title: 'המודעות שלי · 4Rent' };

export default function Page() {
  return <MyItemsPage />;
}
