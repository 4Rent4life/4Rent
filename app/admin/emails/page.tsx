// Route /admin/emails: renders AdminEmails (components/admin/Emails.tsx).
import { Suspense } from 'react';
import { AdminEmails } from '@/components/admin/Emails';

export default function Page() {
  return <Suspense><AdminEmails /></Suspense>;
}
