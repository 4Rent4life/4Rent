import type { Metadata } from 'next';
import { AccountChats } from '@/components/AccountArea';

export const metadata: Metadata = { title: "צ'אטים · 4Rent" };

export default function Page() {
  return <AccountChats />;
}