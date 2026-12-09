// Route /admin/users: renders AdminUsers (components/admin/Users.tsx).
import { Suspense } from 'react';
import { AdminUsers } from '@/components/admin/Users';

export default function Page() {
  return <Suspense><AdminUsers /></Suspense>;
}
