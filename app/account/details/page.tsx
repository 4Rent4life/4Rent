// Route /account/details: renders AccountDetails (components/account/AccountDetails.tsx).
import type { Metadata } from 'next';
import { AccountDetails } from '@/components/account/AccountDetails';

export const metadata: Metadata = { title: 'עדכון פרטים · 4Rent' };

export default function Page() {
  return <AccountDetails />;
}