// DEV ONLY: the handover page with sample data, for design reviews and screenshots
// (/dev/pickup?step=open|sent|return|done). Not available on the built site.
import { notFound } from 'next/navigation';
import { PickupPreview, type PreviewStep } from './preview';

const STEPS: PreviewStep[] = ['open', 'sent', 'return', 'done'];

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  const { step } = await searchParams;
  return <PickupPreview step={STEPS.find(s => s === step) ?? 'open'} />;
}
