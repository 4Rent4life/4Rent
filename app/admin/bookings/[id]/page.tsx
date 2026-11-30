import { AdminBooking } from '@/components/admin/Bookings';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <AdminBooking id={Number((await params).id)} />;
}
