import type { Metadata } from 'next';
import { AccountDetails } from '@/components/AccountArea';

export const metadata: Metadata = { title: 'עדכון פרטים · 4Rent' };

export default function Page() {
  return <AccountDetails />;
}