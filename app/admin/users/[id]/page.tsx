import { AdminUser } from '@/components/admin/Users';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <AdminUser id={(await params).id} />;
}
