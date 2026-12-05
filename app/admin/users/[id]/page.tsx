// Old address /admin/users/<id>: redirects to the users list with that user open.
import { redirect } from 'next/navigation';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/admin/users?id=${(await params).id}`);
}
