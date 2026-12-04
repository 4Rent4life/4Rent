import type { Metadata } from 'next';
import { AccountFavorites } from '@/components/AccountArea';

export const metadata: Metadata = { title: 'פריטים שאהבתי · 4Rent' };

export default function Page() {
  return <AccountFavorites />;
}