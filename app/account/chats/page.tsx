// Route /account/chats: renders AccountChats (components/account/AccountChats.tsx).
import type { Metadata } from 'next';
import { AccountChats } from '@/components/account/AccountChats';

export const metadata: Metadata = { title: "צ'אטים · 4Rent" };

export default function Page() {
  return <AccountChats />;
}