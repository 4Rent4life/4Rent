import { Suspense } from 'react';
import { AdminItems } from '@/components/admin/Items';

export default function Page() {
  return <Suspense><AdminItems /></Suspense>;
}
