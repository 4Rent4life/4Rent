// The bookings list moved into the personal area; old links (emails, bookmarks) still work.
import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/account/bookings');
}