// Route /admin/reports: renders AdminReports (components/admin/Reports.tsx).
import { Suspense } from 'react';
import { AdminReports } from '@/components/admin/Reports';

export default function Page() {
  return <Suspense><AdminReports /></Suspense>;
}
