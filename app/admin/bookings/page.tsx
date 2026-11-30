import { Suspense } from 'react';
import { AdminBookings } from '@/components/admin/Bookings';

export default function Page() {
  return <Suspense><AdminBookings /></Suspense>;
}
