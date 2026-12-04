// Routes /account/*: the personal area frame (side menu) around each section.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AccountShell } from '@/components/account/AccountArea';

export const metadata: Metadata = { title: 'אזור אישי · 4Rent', robots: { index: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}