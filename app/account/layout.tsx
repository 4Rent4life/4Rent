import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AccountShell } from '@/components/AccountArea';

export const metadata: Metadata = { title: 'אזור אישי · 4Rent', robots: { index: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}