// Route /account/favorites: renders AccountFavorites (components/account/AccountFavorites.tsx).
import type { Metadata } from 'next';
import { AccountFavorites } from '@/components/account/AccountFavorites';

export const metadata: Metadata = { title: 'פריטים שאהבתי · 4Rent' };

export default function Page() {
  return <AccountFavorites />;
}