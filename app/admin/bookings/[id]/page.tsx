// Old address /admin/bookings/<id>: redirects to the bookings list with that booking open.
import { redirect } from 'next/navigation';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/admin/bookings?id=${(await params).id}`);
}
