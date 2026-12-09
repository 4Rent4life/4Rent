// Route /item/[id]: renders ItemPage (components/item/ItemPage.tsx).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { UNIT_LABEL } from '@/lib/data';
import { loadItems, supabase } from '@/lib/items';
import { ils } from '@/lib/money';
import { itemPhoto } from '@/lib/photos';
import { ItemPage } from '@/components/item/ItemPage';

export const revalidate = 60;

export async function generateStaticParams() {
  const { items } = await loadItems();
  return items.map(it => ({ id: String(it.id) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { items } = await loadItems();
  const it = items.find(x => x.id === Number(id));
  if (!it) return { title: 'הפריט לא נמצא · 4Rent' };
  const description = `${it.title} להשכרה ב${it.city}, ${ils(it.price)} ${UNIT_LABEL[it.unit]}. משלמים רק אחרי שבעל הפריט מאשר.`;
  const image = itemPhoto(it, 1200);
  return {
    title: `${it.title} · להשכרה ב${it.city} · 4Rent`,
    description,
    openGraph: { title: `${it.title} · 4Rent`, description, locale: 'he_IL', type: 'website', ...(image ? { images: [{ url: image, width: 1200, height: 900 }] } : {}) },
  };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  // an address of an item that does not exist (or is not listed) is a real 404, not an empty page with status 200;
  // the listing may be newer than the cached list, so ask the database before giving up
  const { items, source } = await loadItems();
  if (source === 'supabase' && !items.some(it => it.id === id)) {
    const { data } = Number.isInteger(id) ? await supabase()!.from('items').select('id').eq('id', id).eq('status', 'active').maybeSingle() : { data: null };
    if (!data) notFound();
  }
  return <ItemPage id={id} />;
}