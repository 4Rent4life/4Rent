// Routes /admin/*: the staff area frame (its own design, app/admin/admin.css).
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin/AdminShell';
import './admin.css';

export const metadata: Metadata = { title: 'ניהול · 4Rent', robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
